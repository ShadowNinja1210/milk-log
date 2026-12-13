import React from 'react';
import { Alert } from 'react-native';
import { QueryClient, onlineManager } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import NetInfo from '@react-native-community/netinfo';
import { secureStorage, supabase } from './supabase';
import type { Delivery, DeliveryRow, Payment, Role, StandingOrder } from './types';

onlineManager.setEventListener((setOnline) =>
  NetInfo.addEventListener((s) => setOnline(s.isConnected !== false && s.isInternetReachable !== false)),
);

// A queued write must survive a bad connection. Right after reconnecting, the login
// token may not be renewed yet, and a request sent then is refused and lost.
const NOT_SIGNED_IN = 'not_signed_in';
async function requireSession() {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error(NOT_SIGNED_IN);
}
const isTemporary = (error: unknown) =>
  /not_signed_in|network request failed|fetch failed|failed to fetch|jwt expired|aborted|timed? ?out/i
    .test((error as { message?: string })?.message ?? '');

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { gcTime: 1000 * 60 * 60 * 24 * 7, staleTime: 15_000, retry: 2 },
    mutations: {
      // connection trouble: keep trying. A refusal (cutoff passed, not allowed): give up after 3 tries.
      retry: (failures, error) => isTemporary(error) || failures < 2,
      retryDelay: (failures) => Math.min(1000 * 2 ** failures, 15_000),
      gcTime: 1000 * 60 * 60 * 24 * 7,
    },
  },
});

// Offline cache is encrypted on the phone (same AES scheme as the login session).
export const persister = createAsyncStoragePersister({
  storage: secureStorage,
  key: 'milklog.cache',
  throttleTime: 1500,
  // Only paused writes are resumed after a restart, so save the ones still retrying as paused.
  serialize: (c) => JSON.stringify({
    ...c,
    clientState: { ...c.clientState, mutations: c.clientState.mutations.map((m) => ({ ...m, state: { ...m.state, isPaused: true } })) },
  }),
});

/* ---------- Offline-capable mutations (queued while offline, replayed on reconnect) ---------- */

export type SetQtyVars = {
  as: Role; customer_id: string; product_id: string; delivery_date: string; quantity: number;
  /** Lets an item added to the milkman's list show up before the server answers. */
  labels?: Pick<DeliveryRow, 'customers' | 'products'>;
};
export type ApproveVars = { ids: string[] };
export type GenerateVars = { date: string };
export type StandingVars = {
  customer_id: string; product_id: string; quantity: number;
  /** Sent only for a product added while the customer is paused. */
  paused_from?: string; paused_until?: string | null;
};
export type PauseVars = { customer_id: string; from: string | null; until: string | null };
export type PayVars = Payment;
export const MUT = { setQty: ['setQty'], approve: ['approve'], generate: ['generate'], standing: ['standing'], pause: ['pause'], pay: ['pay'] } as const;

// One queue for all writes, so taps made offline reach the server in the order they were made.
const scope = { id: 'writes' };

// A change can be refused long after the tap (made offline, sent after the cutoff).
// The screen then snaps back, so say why. Bilingual: this runs outside React.
let alerting = false;
function reportRefused(error: unknown) {
  if (alerting) return;
  alerting = true;
  const done = () => { alerting = false; };
  Alert.alert(
    'बदलाव सेव नहीं हुआ · Change not saved',
    (error as { message?: string })?.message?.includes('cutoff_passed')
      ? 'बदलने का समय निकल गया है।\nIt is too late to change this.'
      : 'दोबारा करें।\nPlease try again.',
    [{ text: 'ठीक है', onPress: done }],
    { onDismiss: done },
  );
}

/** Refetch everything derived from deliveries or the daily order. */
export function refreshDeliveryData() {
  for (const key of ['deliveries', 'my-deliveries', 'history-counts', 'plan', 'bill-preview']) {
    queryClient.invalidateQueries({ queryKey: [key] });
  }
}

queryClient.setMutationDefaults(MUT.setQty, {
  scope,
  onError: reportRefused,
  mutationFn: async (v: SetQtyVars) => {
    await requireSession();
    const { error } = await supabase
      .from('deliveries')
      .upsert(
        { customer_id: v.customer_id, product_id: v.product_id, delivery_date: v.delivery_date, quantity: v.quantity },
        { onConflict: 'customer_id,product_id,delivery_date' },
      );
    if (error) throw error;
  },
  onMutate: async (v: SetQtyVars) => {
    const status = v.as === 'milkman' ? 'approved' as const : 'not_reviewed' as const;
    const source = v.as === 'milkman' ? 'milkman' as const : 'customer' as const;
    const tmp = { id: `tmp-${v.customer_id}-${v.product_id}-${v.delivery_date}`, customer_id: v.customer_id, product_id: v.product_id, delivery_date: v.delivery_date, quantity: v.quantity, status, source };
    const same = (r: Delivery) => r.customer_id === v.customer_id && r.product_id === v.product_id && r.delivery_date === v.delivery_date;
    const patch = <T extends Delivery>(rows: T[]) => rows.map((r) => (same(r) ? { ...r, quantity: v.quantity, status, source } : r));

    queryClient.setQueryData<DeliveryRow[]>(['deliveries', v.delivery_date], (old) => {
      if (!old) return old;
      if (old.some(same)) return patch(old);
      return v.labels ? [...old, { ...tmp, ...v.labels }] : old;
    });
    if (v.as === 'customer') {
      queryClient.setQueriesData<Delivery[]>({ queryKey: ['my-deliveries'] }, (old) => {
        if (!old) return old;
        return old.some(same) ? patch(old) : [...old, tmp];
      });
    }
  },
  onSettled: () => {
    if (queryClient.isMutating({ mutationKey: MUT.setQty }) <= 1) refreshDeliveryData();
  },
});

queryClient.setMutationDefaults(MUT.approve, {
  scope,
  onError: reportRefused,
  mutationFn: async (v: ApproveVars) => {
    await requireSession();
    if (v.ids.length === 0) return;
    const { error } = await supabase.from('deliveries').update({ status: 'approved' }).in('id', v.ids).neq('status', 'approved');
    if (error) throw error;
  },
  onMutate: async (v: ApproveVars) => {
    const ids = new Set(v.ids);
    queryClient.setQueriesData<DeliveryRow[]>({ queryKey: ['deliveries'] }, (old) =>
      old?.map((r) => (ids.has(r.id) ? { ...r, status: 'approved' as const } : r)));
  },
  onSettled: refreshDeliveryData,
});

queryClient.setMutationDefaults(MUT.generate, {
  scope,
  mutationFn: async (v: GenerateVars) => {
    await requireSession();
    const { data, error } = await supabase.rpc('generate_deliveries', { p_date: v.date });
    if (error) throw error;
    return data as number;
  },
  onSettled: refreshDeliveryData,
});

queryClient.setMutationDefaults(MUT.standing, {
  scope,
  onError: reportRefused,
  mutationFn: async (v: StandingVars) => {
    await requireSession();
    const { error } = await supabase.from('standing_orders').upsert(v, { onConflict: 'customer_id,product_id' });
    if (error) throw error;
  },
  onMutate: async (v: StandingVars) => {
    queryClient.setQueryData<StandingOrder[]>(['standing', v.customer_id], (old) => {
      const list = old ?? [];
      if (list.some((r) => r.product_id === v.product_id)) return list.map((r) => (r.product_id === v.product_id ? { ...r, quantity: v.quantity } : r));
      return [...list, { id: `tmp-${v.product_id}`, paused_from: null, paused_until: null, ...v }];
    });
  },
  onSettled: (_d: unknown, _e: unknown, v: StandingVars) => {
    queryClient.invalidateQueries({ queryKey: ['standing', v.customer_id] });
    refreshDeliveryData();
  },
});

queryClient.setMutationDefaults(MUT.pause, {
  scope,
  onError: reportRefused,
  mutationFn: async (v: PauseVars) => {
    await requireSession();
    const { error } = await supabase.from('standing_orders').update({ paused_from: v.from, paused_until: v.until }).eq('customer_id', v.customer_id);
    if (error) throw error;
  },
  onMutate: async (v: PauseVars) => {
    queryClient.setQueryData<StandingOrder[]>(['standing', v.customer_id], (old) =>
      old?.map((r) => ({ ...r, paused_from: v.from, paused_until: v.until })));
  },
  onSettled: (_d: unknown, _e: unknown, v: PauseVars) => {
    queryClient.invalidateQueries({ queryKey: ['standing', v.customer_id] });
    refreshDeliveryData();
  },
});

// The id is made on the phone, so a replay after a lost reply cannot record the same money twice.
queryClient.setMutationDefaults(MUT.pay, {
  scope,
  onError: reportRefused,
  mutationFn: async (v: PayVars) => {
    await requireSession();
    const { error } = await supabase.from('payments').upsert(v, { onConflict: 'id', ignoreDuplicates: true });
    if (error) throw error;
  },
  onMutate: async (v: PayVars) => {
    queryClient.setQueryData<Payment[]>(['payments', v.customer_id], (old) => (old ? [v, ...old.filter((p) => p.id !== v.id)] : old));
  },
  onSettled: (_d: unknown, _e: unknown, v: PayVars) => {
    queryClient.invalidateQueries({ queryKey: ['payments', v.customer_id] });
    queryClient.invalidateQueries({ queryKey: ['balances'] });
  },
});

export function AppQueryProvider({ children }: { children: React.ReactNode }) {
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister, maxAge: 1000 * 60 * 60 * 24 * 7, buster: 'v1',
        dehydrateOptions: {
          // The default drops a query whose latest refetch failed, which empties the offline copy.
          shouldDehydrateQuery: (q) => q.state.data !== undefined,
          shouldDehydrateMutation: (m) => m.state.status === 'pending',
        },
      }}
      onSuccess={() => { queryClient.resumePausedMutations().then(() => queryClient.invalidateQueries()); }}
    >
      {children}
    </PersistQueryClientProvider>
  );
}

export async function clearLocalData() {
  queryClient.clear();
  await persister.removeClient();
}
