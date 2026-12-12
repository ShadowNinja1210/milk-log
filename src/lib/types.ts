export type Role = 'milkman' | 'customer';
export type Profile = { role: Role; customer_id: string | null };

export type Customer = {
  id: string; name: string; flat_no: string; phone: string | null; address_notes: string | null;
  route_order: number; cutoff_time: string | null; cutoff_days_before: number | null;
  billing_cycle_start_day: number | null; active: boolean;
};
export type Product = { id: string; name: string; unit: string; sort_order: number; active: boolean };
export type StandingOrder = {
  id: string; customer_id: string; product_id: string; quantity: number;
  paused_from: string | null; paused_until: string | null;
};
export type Delivery = {
  id: string; customer_id: string; product_id: string; delivery_date: string; quantity: number;
  source: 'auto' | 'customer' | 'milkman'; status: 'not_reviewed' | 'approved';
};
export type DeliveryRow = Delivery & {
  customers: Pick<Customer, 'name' | 'flat_no' | 'route_order'> | null;
  products: Pick<Product, 'name' | 'unit'> | null;
};
export type HistoryRow = {
  id: number; actor_role: string; old_quantity: number | null; new_quantity: number | null;
  old_status: string | null; new_status: string | null; changed_at: string;
};
export type Settings = { cutoff_time: string; cutoff_days_before: number; billing_cycle_start_day: number; timezone: string };
