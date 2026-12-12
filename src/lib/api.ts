import { useQuery } from '@tanstack/react-query';
import { supabase } from './supabase';
import type {
  BillPreview, Customer, Delivery, DeliveryRow, HistoryRow, Invoice, Payment, PlanRow, Price, Product, Settings, StandingOrder,
} from './types';

const num = <T extends { quantity: unknown }>(r: T) => ({ ...r, quantity: Number(r.quantity) });

export function useSettings() {
  return useQuery({
    queryKey: ['settings'],
    queryFn: async (): Promise<Settings> => {
      const { data, error } = await supabase.from('settings').select('cutoff_time,cutoff_days_before,billing_cycle_start_day,timezone').eq('id', 1).single();
      if (error) throw error;
      return data as Settings;
    },
  });
}

export function useProducts() {
  return useQuery({
    queryKey: ['products'],
    queryFn: async (): Promise<Product[]> => {
      const { data, error } = await supabase.from('products').select('*').order('sort_order').order('name');
      if (error) throw error;
      return data as Product[];
    },
  });
}

export function useCustomers() {
  return useQuery({
    queryKey: ['customers'],
    queryFn: async (): Promise<Customer[]> => {
      const { data, error } = await supabase.from('customers').select('*').order('route_order').order('name');
      if (error) throw error;
      return data as Customer[];
    },
  });
}

export function useMyCustomer(customerId: string | null | undefined) {
  return useQuery({
    queryKey: ['my-customer', customerId],
    enabled: !!customerId,
    queryFn: async (): Promise<Customer> => {
      const { data, error } = await supabase.from('customers').select('*').eq('id', customerId!).single();
      if (error) throw error;
      return data as Customer;
    },
  });
}

export function useDayDeliveries(date: string) {
  return useQuery({
    queryKey: ['deliveries', date],
    queryFn: async (): Promise<DeliveryRow[]> => {
      const { data, error } = await supabase
        .from('deliveries')
        .select('id,customer_id,product_id,delivery_date,quantity,source,status,customers(name,flat_no,route_order),products(name,unit)')
        .eq('delivery_date', date);
      if (error) throw error;
      return (data as unknown as DeliveryRow[]).map(num);
    },
  });
}

export function useMyDeliveries(from: string, to: string) {
  return useQuery({
    queryKey: ['my-deliveries', from, to],
    queryFn: async (): Promise<Delivery[]> => {
      const { data, error } = await supabase
        .from('deliveries')
        .select('id,customer_id,product_id,delivery_date,quantity,source,status')
        .gte('delivery_date', from).lte('delivery_date', to);
      if (error) throw error;
      return (data as Delivery[]).map(num);
    },
  });
}

export function useStandingOrders(customerId: string | null | undefined) {
  return useQuery({
    queryKey: ['standing', customerId],
    enabled: !!customerId,
    queryFn: async (): Promise<StandingOrder[]> => {
      const { data, error } = await supabase.from('standing_orders').select('*').eq('customer_id', customerId!);
      if (error) throw error;
      return (data as StandingOrder[]).map(num);
    },
  });
}

export async function fetchHistory(deliveryId: string): Promise<HistoryRow[]> {
  const { data, error } = await supabase
    .from('delivery_history')
    .select('id,actor_role,old_quantity,new_quantity,old_status,new_status,changed_at')
    .eq('delivery_id', deliveryId)
    .order('changed_at', { ascending: true });
  if (error) throw error;
  return data as HistoryRow[];
}

/** How many history rows each delivery of a day has (1 = created only). Milkman only (RLS). */
export function useHistoryCounts(date: string) {
  return useQuery({
    queryKey: ['history-counts', date],
    queryFn: async (): Promise<Record<string, number>> => {
      const { data, error } = await supabase
        .from('delivery_history')
        .select('delivery_id, deliveries!inner(delivery_date)')
        .eq('deliveries.delivery_date', date)
        .limit(5000);
      if (error) throw error;
      const counts: Record<string, number> = {};
      for (const r of data as unknown as { delivery_id: string }[]) counts[r.delivery_id] = (counts[r.delivery_id] ?? 0) + 1;
      return counts;
    },
  });
}

/** Every price row the signed-in user may see (customers: common prices and their own). */
export function usePrices() {
  return useQuery({
    queryKey: ['prices'],
    queryFn: async (): Promise<Price[]> => {
      const { data, error } = await supabase.from('prices').select('id,product_id,customer_id,price,effective_from');
      if (error) throw error;
      return data as Price[];
    },
  });
}

/** What the daily order is worth per date, with the cutoff applied by the database. */
export function usePlan(customerId: string | null | undefined, from: string, to: string) {
  return useQuery({
    queryKey: ['plan', customerId, from, to],
    enabled: !!customerId,
    queryFn: async (): Promise<PlanRow[]> => {
      const { data, error } = await supabase.rpc('planned_deliveries', { p_customer: customerId!, p_from: from, p_to: to });
      if (error) throw error;
      return (data as PlanRow[]).map(num);
    },
  });
}

export function useBillPreview(customerId: string | null | undefined, start: string, end: string) {
  return useQuery({
    queryKey: ['bill-preview', customerId, start, end],
    enabled: !!customerId && start <= end,
    queryFn: async (): Promise<BillPreview> => {
      const { data, error } = await supabase.rpc('bill_preview', { p_customer: customerId!, p_start: start, p_end: end });
      if (error) throw error;
      return data as BillPreview;
    },
  });
}

export function useInvoices(customerId: string | null | undefined) {
  return useQuery({
    queryKey: ['invoices', customerId],
    enabled: !!customerId,
    queryFn: async (): Promise<Invoice[]> => {
      const { data, error } = await supabase.from('invoices').select('*').eq('customer_id', customerId!).order('period_start', { ascending: false });
      if (error) throw error;
      return data as Invoice[];
    },
  });
}

export function usePayments(customerId: string | null | undefined) {
  return useQuery({
    queryKey: ['payments', customerId],
    enabled: !!customerId,
    queryFn: async (): Promise<Payment[]> => {
      const { data, error } = await supabase
        .from('payments').select('id,customer_id,amount,paid_on,method,note')
        .eq('customer_id', customerId!)
        .order('paid_on', { ascending: false }).order('created_at', { ascending: false });
      if (error) throw error;
      return data as Payment[];
    },
  });
}

/** Balance per customer id, for the customer list. */
export function useBalances() {
  return useQuery({
    queryKey: ['balances'],
    queryFn: async (): Promise<Record<string, number>> => {
      const { data, error } = await supabase.rpc('customer_balances');
      if (error) throw error;
      return Object.fromEntries((data as { customer_id: string; balance: number }[]).map((r) => [r.customer_id, Number(r.balance)]));
    },
  });
}
