-- NOT APPLIED to the live project. Optional: run this only if lists should be created
-- even on days nobody opens the app.
-- Each day's list is created automatically, so a day is never left unbilled
-- because nobody pressed "Create list". To switch off:
--   select cron.unschedule('milklog-daily-list');
create extension if not exists pg_cron;

create function private.generate_day(p_date date)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_count int;
begin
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
revoke all on function private.generate_day(date) from public, anon, authenticated;

create or replace function public.generate_deliveries(p_date date)
returns integer language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_milkman() then raise exception 'not_allowed'; end if;
  return private.generate_day(p_date);
end $$;

-- pg_cron runs on UTC: 18:35 is 00:05 in India.
select cron.schedule('milklog-daily-list', '35 18 * * *', 'select private.generate_day(private.today())');
