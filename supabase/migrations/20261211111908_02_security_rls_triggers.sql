-- ===== Helpers (private schema, not exposed through the API) =====
create or replace function private.is_milkman() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where user_id = (select auth.uid()) and role = 'milkman');
$$;

create or replace function private.current_customer_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select customer_id from public.profiles where user_id = (select auth.uid()) and role = 'customer' limit 1;
$$;

create or replace function private.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where user_id = (select auth.uid()));
$$;

create or replace function private.today() returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone (select timezone from public.settings where id = 1))::date;
$$;

-- cutoff = (delivery_date - days_before) at cutoff_time, in the configured timezone; customer override wins
create or replace function private.cutoff_at(p_customer uuid, p_date date) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select ((p_date - coalesce(c.cutoff_days_before, s.cutoff_days_before)) + coalesce(c.cutoff_time, s.cutoff_time)) at time zone s.timezone
  from public.settings s left join public.customers c on c.id = p_customer
  where s.id = 1;
$$;

revoke all on function private.is_milkman(), private.current_customer_id(), private.is_member(), private.today(), private.cutoff_at(uuid, date) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.is_milkman(), private.current_customer_id(), private.is_member(), private.today(), private.cutoff_at(uuid, date) to authenticated;

-- ===== Delivery guard: enforces who can change what, cutoff and review status =====
create or replace function private.deliveries_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_cust uuid;
begin
  if (select auth.uid()) is null then
    return new;  -- internal / service role
  end if;

  if private.is_milkman() then
    if tg_op = 'INSERT' then
      if new.source <> 'auto' then new.source := 'milkman'; new.status := 'approved'; end if;
    elsif new.quantity is distinct from old.quantity then
      new.source := 'milkman'; new.status := 'approved';
    end if;
    new.updated_at := now();
    return new;
  end if;

  v_cust := private.current_customer_id();
  if v_cust is null or new.customer_id <> v_cust then
    raise exception 'not_allowed';
  end if;
  if now() >= private.cutoff_at(new.customer_id, new.delivery_date) then
    raise exception 'cutoff_passed';
  end if;

  if tg_op = 'UPDATE' then
    if new.customer_id <> old.customer_id or new.product_id <> old.product_id or new.delivery_date <> old.delivery_date then
      raise exception 'not_allowed';
    end if;
    if new.quantity is not distinct from old.quantity then
      new.status := old.status; new.source := old.source; new.updated_at := old.updated_at;
      return new;  -- customers cannot approve
    end if;
  end if;

  new.source := 'customer';
  new.status := 'not_reviewed';
  new.updated_at := now();
  return new;
end $$;

create or replace function private.deliveries_history() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_role text;
begin
  v_role := case when private.is_milkman() then 'milkman'
                 when private.current_customer_id() is not null then 'customer'
                 else 'system' end;
  if tg_op = 'INSERT' then
    insert into public.delivery_history (delivery_id, changed_by, actor_role, new_quantity, new_status)
    values (new.id, (select auth.uid()), v_role, new.quantity, new.status);
  elsif new.quantity is distinct from old.quantity or new.status is distinct from old.status then
    insert into public.delivery_history (delivery_id, changed_by, actor_role, old_quantity, new_quantity, old_status, new_status)
    values (new.id, (select auth.uid()), v_role, old.quantity, new.quantity, old.status, new.status);
  end if;
  return null;
end $$;

revoke all on function private.deliveries_guard(), private.deliveries_history() from public, anon, authenticated;

create trigger deliveries_guard_trg before insert or update on public.deliveries
  for each row execute function private.deliveries_guard();
create trigger deliveries_history_trg after insert or update on public.deliveries
  for each row execute function private.deliveries_history();

-- ===== Row level security =====
alter table public.settings enable row level security;
alter table public.customers enable row level security;
alter table public.products enable row level security;
alter table public.prices enable row level security;
alter table public.standing_orders enable row level security;
alter table public.deliveries enable row level security;
alter table public.delivery_history enable row level security;
alter table public.payments enable row level security;
alter table public.invoices enable row level security;
alter table public.profiles enable row level security;
alter table public.invites enable row level security;
alter table public.invite_attempts enable row level security;

-- settings
create policy settings_read on public.settings for select to authenticated using ((select private.is_member()));
create policy settings_milkman_update on public.settings for update to authenticated
  using ((select private.is_milkman())) with check ((select private.is_milkman()));

-- customers
create policy customers_read on public.customers for select to authenticated
  using ((select private.is_milkman()) or id = (select private.current_customer_id()));
create policy customers_milkman_write on public.customers for all to authenticated
  using ((select private.is_milkman())) with check ((select private.is_milkman()));

-- products
create policy products_read on public.products for select to authenticated using ((select private.is_member()));
create policy products_milkman_write on public.products for all to authenticated
  using ((select private.is_milkman())) with check ((select private.is_milkman()));

-- prices
create policy prices_read on public.prices for select to authenticated
  using ((select private.is_milkman()) or customer_id is null and (select private.is_member())
         or customer_id = (select private.current_customer_id()));
create policy prices_milkman_write on public.prices for all to authenticated
  using ((select private.is_milkman())) with check ((select private.is_milkman()));

-- standing orders (customer may set own daily quantity)
create policy standing_read on public.standing_orders for select to authenticated
  using ((select private.is_milkman()) or customer_id = (select private.current_customer_id()));
create policy standing_insert on public.standing_orders for insert to authenticated
  with check ((select private.is_milkman()) or customer_id = (select private.current_customer_id()));
create policy standing_update on public.standing_orders for update to authenticated
  using ((select private.is_milkman()) or customer_id = (select private.current_customer_id()))
  with check ((select private.is_milkman()) or customer_id = (select private.current_customer_id()));
create policy standing_delete on public.standing_orders for delete to authenticated
  using ((select private.is_milkman()));

-- deliveries (trigger enforces cutoff, status and column rules)
create policy deliveries_read on public.deliveries for select to authenticated
  using ((select private.is_milkman()) or customer_id = (select private.current_customer_id()));
create policy deliveries_insert on public.deliveries for insert to authenticated
  with check ((select private.is_milkman()) or customer_id = (select private.current_customer_id()));
create policy deliveries_update on public.deliveries for update to authenticated
  using ((select private.is_milkman()) or customer_id = (select private.current_customer_id()))
  with check ((select private.is_milkman()) or customer_id = (select private.current_customer_id()));
create policy deliveries_delete on public.deliveries for delete to authenticated
  using ((select private.is_milkman()));

-- history: milkman only
create policy history_milkman_read on public.delivery_history for select to authenticated
  using ((select private.is_milkman()));

-- payments / invoices
create policy payments_read on public.payments for select to authenticated
  using ((select private.is_milkman()) or customer_id = (select private.current_customer_id()));
create policy payments_milkman_write on public.payments for all to authenticated
  using ((select private.is_milkman())) with check ((select private.is_milkman()));
create policy invoices_read on public.invoices for select to authenticated
  using ((select private.is_milkman()) or customer_id = (select private.current_customer_id()));
create policy invoices_milkman_write on public.invoices for all to authenticated
  using ((select private.is_milkman())) with check ((select private.is_milkman()));

-- profiles: read own (or milkman reads all); writes only through definer functions
create policy profiles_read on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_milkman()));

-- invites: milkman can see metadata only; no write policies (functions only). invite_attempts: no policies = deny all
create policy invites_milkman_read on public.invites for select to authenticated
  using ((select private.is_milkman()));

-- ===== Defense in depth: no anonymous-role access, minimal grants for sensitive tables =====
revoke all on all tables in schema public from anon;
revoke insert, update, delete on public.profiles, public.invites, public.delivery_history from authenticated;
revoke all on public.invite_attempts from authenticated;
