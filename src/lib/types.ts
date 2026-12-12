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
/** `price: null` on a customer row means "back to the common price from this date". */
export type Price = { id: string; product_id: string; customer_id: string | null; price: number | null; effective_from: string };
export type BillLine = { product_id: string; name: string; unit: string; quantity: number; amount: number };
export type BillPreview = { lines: BillLine[]; total: number; delivery_days: number; missing_price: string[]; unreviewed: number };
export type Invoice = {
  id: string; customer_id: string; period_start: string; period_end: string; subtotal: number;
  lines: BillLine[]; unreviewed_count: number; created_at: string;
};
export type PayMethod = 'cash' | 'upi' | 'other';
export type Payment = { id: string; customer_id: string; amount: number; paid_on: string; method: PayMethod; note: string | null };
export type PlanRow = { delivery_date: string; product_id: string; quantity: number };
