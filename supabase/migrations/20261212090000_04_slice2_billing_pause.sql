-- Slice 2: price overrides that can be ended, bill preview, balances, and a
-- cutoff that also covers the daily (standing) order and pauses.

/* ---------- Prices ---------- */

-- A customer row with a null price means "back to the common price from this date".
alter table public.prices alter column price drop not null;
alter table public.prices add constraint prices_null_only_for_customer check (price is not null or customer_id is not null);

create or replace function public.price_for(p_customer uuid, p_product uuid, p_date date)
returns numeric language sql stable set search_path = '' as $$
  select coalesce(
    (select pr.price from public.prices pr
      where pr.product_id = p_product and pr.customer_id = p_customer and pr.effective_from <= p_date
      order by pr.effective_from desc limit 1),
    (select pr.price from public.prices pr
      where pr.product_id = p_product and pr.customer_id is null and pr.effective_from <= p_date
      order by pr.effective_from desc limit 1));
$$;

-- Security invoker: RLS lets only the milkman write.
create function public.set_price(p_product uuid, p_price numeric, p_from date, p_customer uuid default null)
returns void language sql set search_path = '' as $$
  insert into public.prices (product_id, customer_id, price, effective_from)
  values (p_product, p_customer, p_price, p_from)
  on conflict (product_id, (coalesce(customer_id, '00000000-0000-0000-0000-000000000000'::uuid)), effective_from)
  do update set price = excluded.price;
$$;

/* ---------- Bills and balances ---------- */

create function public.bill_preview(p_customer uuid, p_start date, p_end date)
returns jsonb language sql stable set search_path = '' as $$
  with d as (
    select x.product_id, p.name, p.unit, x.delivery_date, x.quantity, x.status, x.source,
           public.price_for(x.customer_id, x.product_id, x.delivery_date) as price
    from public.deliveries x join public.products p on p.id = x.product_id
    where x.customer_id = p_customer and x.delivery_date between p_start and p_end
  ), l as (
    select product_id, name, unit, sum(quantity) as qty, round(coalesce(sum(quantity * price), 0), 2) as amt
    from d where quantity > 0 group by product_id, name, unit
  )
  select jsonb_build_object(
    'lines', coalesce((select jsonb_agg(jsonb_build_object('product_id', product_id, 'name', name, 'unit', unit,
                                        'quantity', qty, 'amount', amt) order by name) from l), '[]'::jsonb),
    'total', coalesce((select sum(amt) from l), 0),
    'delivery_days', (select count(distinct delivery_date) from d where quantity > 0),
    'missing_price', coalesce((select jsonb_agg(distinct name) from d where quantity > 0 and price is null), '[]'::jsonb),
    'unreviewed', (select count(*) from d where status = 'not_reviewed' and source = 'customer'));
$$;

create or replace function public.generate_invoice(p_customer uuid, p_start date, p_end date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_bill jsonb;
begin
  if not private.is_milkman() then raise exception 'not_allowed'; end if;
  if p_end < p_start then raise exception 'invalid_period'; end if;
  if exists (select 1 from public.invoices i where i.customer_id = p_customer
             and daterange(i.period_start, i.period_end, '[]') && daterange(p_start, p_end, '[]')) then
    raise exception 'period_overlaps';
  end if;

  v_bill := public.bill_preview(p_customer, p_start, p_end);
  if jsonb_array_length(v_bill->'missing_price') > 0 then raise exception 'missing_price'; end if;

  insert into public.invoices (customer_id, period_start, period_end, subtotal, lines, unreviewed_count)
  values (p_customer, p_start, p_end, (v_bill->>'total')::numeric, v_bill->'lines', (v_bill->>'unreviewed')::int)
  returning id into v_id;
  return v_id;
end $$;

create function public.customer_balances()
returns table (customer_id uuid, balance numeric) language sql stable set search_path = '' as $$
  select c.id, public.customer_balance(c.id) from public.customers c;
$$;

/* ---------- Daily order history, so cutoff applies to it too ---------- */

create table public.standing_history (
  id bigint generated always as identity primary key,
  customer_id uuid not null references public.customers(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  quantity numeric not null,
  paused_from date,
  paused_until date,
  by_milkman boolean not null,
  changed_at timestamptz not null default now()
);
create index standing_history_lookup_idx on public.standing_history (customer_id, product_id, changed_at desc, id desc);
create index standing_history_product_idx on public.standing_history (product_id);
alter table public.standing_history enable row level security;
create policy standing_history_milkman_read on public.standing_history
  for select to authenticated using ((select private.is_milkman()));

insert into public.standing_history (customer_id, product_id, quantity, paused_from, paused_until, by_milkman, changed_at)
select customer_id, product_id, quantity, paused_from, paused_until, true, created_at from public.standing_orders;

-- What the daily order is worth for one date. A milkman change always counts;
-- a customer change counts only if it was made before that date's cutoff.
create function private.planned_quantity(p_customer uuid, p_product uuid, p_date date)
returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case when h.paused_from is not null and p_date >= h.paused_from
                     and (h.paused_until is null or p_date <= h.paused_until)
                then 0 else h.quantity end
    from public.standing_history h
    where h.customer_id = p_customer and h.product_id = p_product
      and (h.by_milkman or h.changed_at < private.cutoff_at(p_customer, p_date))
    order by h.changed_at desc, h.id desc
    limit 1), 0);
$$;
revoke all on function private.planned_quantity(uuid, uuid, date) from public, anon;
grant execute on function private.planned_quantity(uuid, uuid, date) to authenticated;

-- Records every change, then updates already-listed future days that still match
-- the old daily order. Days edited one by one are left alone.
create function private.standing_track()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_milkman boolean := (select auth.uid()) is null or private.is_milkman();
  v_customer uuid;
  v_product uuid;
  v_ids uuid[];
begin
  if tg_op = 'DELETE' then
    -- skip when the delete cascades from a removed customer or product
    insert into public.standing_history (customer_id, product_id, quantity, by_milkman)
    select old.customer_id, old.product_id, 0, v_milkman
    where exists (select 1 from public.customers where id = old.customer_id)
      and exists (select 1 from public.products where id = old.product_id);
    return null;
  end if;

  if tg_op = 'UPDATE' then
    if new.customer_id <> old.customer_id or new.product_id <> old.product_id then
      raise exception 'not_allowed';
    end if;
    if new.quantity is not distinct from old.quantity
       and new.paused_from is not distinct from old.paused_from
       and new.paused_until is not distinct from old.paused_until then
      return null;
    end if;
  end if;

  v_customer := new.customer_id;
  v_product := new.product_id;

  select coalesce(array_agg(d.id), '{}') into v_ids from public.deliveries d
   where d.customer_id = v_customer and d.product_id = v_product
     and d.delivery_date >= private.today()
     and (not v_milkman or d.delivery_date > private.today())
     and d.quantity = private.planned_quantity(v_customer, v_product, d.delivery_date);

  insert into public.standing_history (customer_id, product_id, quantity, paused_from, paused_until, by_milkman)
  values (v_customer, v_product, new.quantity, new.paused_from, new.paused_until, v_milkman);

  update public.deliveries d
     set quantity = private.planned_quantity(v_customer, v_product, d.delivery_date)
   where d.id = any(v_ids)
     and d.quantity is distinct from private.planned_quantity(v_customer, v_product, d.delivery_date);
  return null;
end $$;
revoke all on function private.standing_track() from public, anon, authenticated;

create trigger standing_orders_track_trg
after insert or update or delete on public.standing_orders
for each row execute function private.standing_track();

create or replace function public.generate_deliveries(p_date date)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_count int;
begin
  if not private.is_milkman() then raise exception 'not_allowed'; end if;
  insert into public.deliveries (customer_id, product_id, delivery_date, quantity, source, status)
  select so.customer_id, so.product_id, p_date, q.qty, 'auto', 'not_reviewed'
  from public.standing_orders so
  join public.customers c on c.id = so.customer_id and c.active
  join public.products p on p.id = so.product_id and p.active
  cross join lateral (select private.planned_quantity(so.customer_id, so.product_id, p_date) as qty) q
  where q.qty > 0
  on conflict (customer_id, product_id, delivery_date) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- Planned quantities for days that have no list yet. Security invoker: RLS on
-- standing_orders limits a customer to their own rows.
create function public.planned_deliveries(p_customer uuid, p_from date, p_to date)
returns table (delivery_date date, product_id uuid, quantity numeric)
language sql stable set search_path = '' as $$
  select g::date, so.product_id, private.planned_quantity(so.customer_id, so.product_id, g::date)
  from public.standing_orders so
  cross join generate_series(p_from::timestamp, least(p_to, p_from + 31)::timestamp, interval '1 day') g
  where so.customer_id = p_customer;
$$;

/* ---------- Grants ---------- */

revoke execute on function public.set_price(uuid, numeric, date, uuid) from public, anon;
revoke execute on function public.bill_preview(uuid, date, date) from public, anon;
revoke execute on function public.customer_balances() from public, anon;
revoke execute on function public.planned_deliveries(uuid, date, date) from public, anon;
grant execute on function public.set_price(uuid, numeric, date, uuid) to authenticated;
grant execute on function public.bill_preview(uuid, date, date) to authenticated;
grant execute on function public.customer_balances() to authenticated;
grant execute on function public.planned_deliveries(uuid, date, date) to authenticated;
