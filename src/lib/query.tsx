import React from 'react';
import { QueryClient, onlineManager } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import NetInfo from '@react-native-community/netinfo';
import { secureStorage, supabase } from './supabase';
import type { DeliveryRow, Role } from './types';

onlineManager.setEventListener((setOnline) =>
  NetInfo.addEventListener((s) => setOnline(s.isConnected !== false && s.isInternetReachable !== false)),
);

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { gcTime: 1000 * 60 * 60 * 24 * 7, staleTime: 15_000, retry: 2 },
    mutations: { retry: 2, gcTime: 1000 * 60 * 60 * 24 * 7 },
  },
});

// Offline cache is encrypted on the phone (same AES scheme as the login session).
export const persister = createAsyncStoragePersister({
  storage: secureStorage,
  key: 'milklog.cache',
  throttleTime: 1500,
});

/* ---------- Offline-capable mutations (queued while offline, replayed on reconnect) ---------- */

export type SetQtyVars = { as: Role; customer_id: string; product_id: string; delivery_date: string; quantity: number };
export type ApproveVars = { ids: string[] };
export type GenerateVars = { date: string };
export type StandingVars = { customer_id: string; product_id: string; quantity: number };
export const MUT = { setQty: ['setQty'], approve: ['approve'], generate: ['generate'], standing: ['standing'] } as const;

type AnyDelivery = { id: string; customer_id: string; product_id: string; delivery_date: string; quantity: number; source: string; status: string };

queryClient.setMutationDefaults(MUT.setQty as unknown as string[], {
  mutationFn: async (v: SetQtyVars) => {
    const { error } = await supabase
      .from('deliveries')
      .upsert(
        { customer_id: v.customer_id, product_id: v.product_id, delivery_date: v.delivery_date, quantity: v.quantity },
        { onConflict: 'customer_id,product_id,delivery_date' },
      );
    if (error) throw error;
  },
  onMutate: async (v: SetQtyVars) => {
    const status = v.as === 'milkman' ? 'approved' : 'not_reviewed';
    const source = v.as === 'milkman' ? 'milkman' : 'customer';
    queryClient.setQueriesData<AnyDelivery[]>({ queryKey: ['deliveries'] }, (old) => {
      if (!old) return old;
      const hit = old.some((r) => r.customer_id === v.customer_id && r.product_id === v.product_id && r.delivery_date === v.delivery_date);
      if (hit) return old.map((r) => (r.customer_id === v.customer_id && r.product_id === v.product_id && r.delivery_date === v.delivery_date
        ? { ...r, quantity: v.quantity, status, source } : r));
      return old;
    });
    queryClient.setQueriesData<AnyDelivery[]>({ queryKey: ['my-deliveries'] }, (old) => {
      if (!old) return old;
      const hit = old.some((r) => r.product_id === v.product_id && r.delivery_date === v.delivery_date);
      if (hit) return old.map((r) => (r.product_id === v.product_id && r.delivery_date === v.delivery_date
        ? { ...r, quantity: v.quantity, status, source } : r));
      return [...old, { id: `tmp-${v.product_id}-${v.delivery_date}`, customer_id: v.customer_id, product_id: v.product_id, delivery_date: v.delivery_date, quantity: v.quantity, status, source }];
    });
  },
  onSettled: () => {
    if (queryClient.isMutating({ mutationKey: MUT.setQty as unknown as string[] }) <= 1) {
      queryClient.invalidateQueries({ queryKey: ['deliveries'] });
    queryClient.invalidateQueries({ queryKey: ['history-counts'] });
      queryClient.invalidateQueries({ queryKey: ['my-deliveries'] });
    }
  },
});

queryClient.setMutationDefaults(MUT.approve as unknown as string[], {
  mutationFn: async (v: ApproveVars) => {
    if (v.ids.length === 0) return;
    const { error } = await supabase.from('deliveries').update({ status: 'approved' }).in('id', v.ids).neq('status', 'approved');
    if (error) throw error;
  },
  onMutate: async (v: ApproveVars) => {
    const ids = new Set(v.ids);
    queryClient.setQueriesData<DeliveryRow[]>({ queryKey: ['deliveries'] }, (old) =>
      old?.map((r) => (ids.has(r.id) ? { ...r, status: 'approved' as const } : r)));
  },
  onSettled: () => { queryClient.invalidateQueries({ queryKey: ['deliveries'] });
    queryClient.invalidateQueries({ queryKey: ['history-counts'] }); },
});

queryClient.setMutationDefaults(MUT.generate as unknown as string[], {
  mutationFn: async (v: GenerateVars) => {
    const { data, error } = await supabase.rpc('generate_deliveries', { p_date: v.date });
    if (error) throw error;
    return data as number;
  },
  onSettled: () => { queryClient.invalidateQueries({ queryKey: ['deliveries'] });
    queryClient.invalidateQueries({ queryKey: ['history-counts'] }); },
});

queryClient.setMutationDefaults(MUT.standing as unknown as string[], {
  mutationFn: async (v: StandingVars) => {
    const { error } = await supabase
      .from('standing_orders')
      .upsert({ customer_id: v.customer_id, product_id: v.product_id, quantity: v.quantity }, { onConflict: 'customer_id,product_id' });
    if (error) throw error;
  },
  onMutate: async (v: StandingVars) => {
    queryClient.setQueryData<{ id: string; customer_id: string; product_id: string; quantity: number; paused_from: string | null; paused_until: string | null }[]>(
      ['standing', v.customer_id],
      (old) => {
        const list = old ?? [];
        if (list.some((r) => r.product_id === v.product_id)) return list.map((r) => (r.product_id === v.product_id ? { ...r, quantity: v.quantity } : r));
        return [...list, { id: `tmp-${v.product_id}`, customer_id: v.customer_id, product_id: v.product_id, quantity: v.quantity, paused_from: null, paused_until: null }];
      },
    );
  },
  onSettled: (_d: unknown, _e: unknown, v: StandingVars) => { queryClient.invalidateQueries({ queryKey: ['standing', v.customer_id] }); },
});

export function AppQueryProvider({ children }: { children: React.ReactNode }) {
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{ persister, maxAge: 1000 * 60 * 60 * 24 * 7, buster: 'v1' }}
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
