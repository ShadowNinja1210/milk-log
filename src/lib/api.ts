import { useQuery } from '@tanstack/react-query';
import { supabase } from './supabase';
import type { Customer, DeliveryRow, Delivery, HistoryRow, Product, Settings, StandingOrder } from './types';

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
