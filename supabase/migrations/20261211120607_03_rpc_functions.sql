-- Price for a customer/product/date: customer-specific price wins over the global one
create or replace function public.price_for(p_customer uuid, p_product uuid, p_date date) returns numeric
language sql stable set search_path = '' as $$
  select pr.price from public.prices pr
  where pr.product_id = p_product and pr.effective_from <= p_date
    and (pr.customer_id = p_customer or pr.customer_id is null)
  order by (pr.customer_id is not null) desc, pr.effective_from desc
  limit 1;
$$;

-- Milkman creates a one-time invite code (shown once, only its hash is stored)
create or replace function public.create_invite(p_customer uuid, p_ttl_hours int default 48) returns text
language plpgsql security definer set search_path = '' as $$
declare v_code text;
begin
  if not private.is_milkman() then raise exception 'not_allowed'; end if;
  if not exists (select 1 from public.customers where id = p_customer) then raise exception 'customer_not_found'; end if;
  p_ttl_hours := greatest(1, least(coalesce(p_ttl_hours, 48), 168));
  v_code := upper(encode(extensions.gen_random_bytes(12), 'hex'));   -- 96 bits of randomness
  update public.invites set expires_at = now() where customer_id = p_customer and used_at is null and expires_at > now();
  insert into public.invites (customer_id, code_hash, expires_at, created_by)
  values (p_customer, extensions.digest(v_code, 'sha256'), now() + make_interval(hours => p_ttl_hours), (select auth.uid()));
  return rtrim(regexp_replace(v_code, '(.{4})', '\1-', 'g'), '-');
end $$;

-- Customer claims an invite; per-user and global attempt limits; single use
create or replace function public.claim_invite(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_norm text; v_inv public.invites%rowtype;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'not_authenticated'); end if;
  if (select count(*) from public.invite_attempts where user_id = v_uid and attempted_at > now() - interval '15 minutes') >= 5
     or (select count(*) from public.invite_attempts where attempted_at > now() - interval '10 minutes') >= 30 then
    return jsonb_build_object('ok', false, 'error', 'too_many_attempts');
  end if;
  if exists (select 1 from public.profiles where user_id = v_uid) then
    return jsonb_build_object('ok', false, 'error', 'already_linked');
  end if;
  v_norm := upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g'));
  select * into v_inv from public.invites
   where code_hash = extensions.digest(v_norm, 'sha256') and used_at is null and expires_at > now()
   for update;
  if not found then
    insert into public.invite_attempts (user_id) values (v_uid);
    return jsonb_build_object('ok', false, 'error', 'invalid_code');
  end if;
  update public.invites set used_at = now(), used_by = v_uid where id = v_inv.id;
  insert into public.profiles (user_id, role, customer_id) values (v_uid, 'customer', v_inv.customer_id);
  return jsonb_build_object('ok', true, 'customer_id', v_inv.customer_id);
end $$;

-- Create auto-logged deliveries for a date from standing orders (skips paused, existing rows untouched)
create or replace function public.generate_deliveries(p_date date) returns int
language plpgsql security definer set search_path = '' as $$
declare v_count int;
begin
  if not private.is_milkman() then raise exception 'not_allowed'; end if;
  insert into public.deliveries (customer_id, product_id, delivery_date, quantity, source, status)
  select so.customer_id, so.product_id, p_date, so.quantity, 'auto', 'not_reviewed'
  from public.standing_orders so
  join public.customers c on c.id = so.customer_id and c.active
  join public.products p on p.id = so.product_id and p.active
  where so.quantity > 0
    and not (so.paused_from is not null and p_date >= so.paused_from and (so.paused_until is null or p_date <= so.paused_until))
  on conflict (customer_id, product_id, delivery_date) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- Suggest a standing quantity: most common quantity over the last 7 days
create or replace function public.suggest_standing_quantity(p_customer uuid, p_product uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select d.quantity from public.deliveries d
  where d.customer_id = p_customer and d.product_id = p_product and d.quantity > 0
    and d.delivery_date >= private.today() - 7 and d.delivery_date <= private.today()
    and (private.is_milkman() or p_customer = private.current_customer_id())
  group by d.quantity
  order by count(*) desc, max(d.delivery_date) desc
  limit 1;
$$;

-- Milkman generates an invoice for any period (cycle chosen by milkman); refuses overlaps and missing prices
create or replace function public.generate_invoice(p_customer uuid, p_start date, p_end date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_lines jsonb; v_total numeric(12,2); v_unrev int; v_missing int;
begin
  if not private.is_milkman() then raise exception 'not_allowed'; end if;
  if p_end < p_start then raise exception 'invalid_period'; end if;
  if exists (select 1 from public.invoices i where i.customer_id = p_customer
             and daterange(i.period_start, i.period_end, '[]') && daterange(p_start, p_end, '[]')) then
    raise exception 'period_overlaps';
  end if;

  select count(*) into v_missing from public.deliveries d
   where d.customer_id = p_customer and d.delivery_date between p_start and p_end and d.quantity > 0
     and public.price_for(d.customer_id, d.product_id, d.delivery_date) is null;
  if v_missing > 0 then raise exception 'missing_price'; end if;

  select count(*) into v_unrev from public.deliveries d
   where d.customer_id = p_customer and d.delivery_date between p_start and p_end
     and d.status = 'not_reviewed' and d.source = 'customer';

  select coalesce(jsonb_agg(jsonb_build_object('product_id', x.product_id, 'name', x.name, 'unit', x.unit,
                            'quantity', x.qty, 'amount', x.amt) order by x.name), '[]'::jsonb),
         coalesce(sum(x.amt), 0)
    into v_lines, v_total
  from (
    select d.product_id, p.name, p.unit, sum(d.quantity) as qty,
           round(sum(d.quantity * public.price_for(d.customer_id, d.product_id, d.delivery_date)), 2) as amt
    from public.deliveries d join public.products p on p.id = d.product_id
    where d.customer_id = p_customer and d.delivery_date between p_start and p_end and d.quantity > 0
    group by d.product_id, p.name, p.unit
  ) x;

  insert into public.invoices (customer_id, period_start, period_end, subtotal, lines, unreviewed_count)
  values (p_customer, p_start, p_end, v_total, v_lines, v_unrev)
  returning id into v_id;
  return v_id;
end $$;

-- Balance = billed - paid (positive = customer owes; negative = advance). RLS limits what a customer can see.
create or replace function public.customer_balance(p_customer uuid) returns numeric
language sql stable set search_path = '' as $$
  select coalesce((select sum(subtotal) from public.invoices where customer_id = p_customer), 0)
       - coalesce((select sum(amount) from public.payments where customer_id = p_customer), 0);
$$;

-- API exposure: signed-in users only
revoke execute on function public.price_for(uuid, uuid, date), public.create_invite(uuid, int), public.claim_invite(text),
  public.generate_deliveries(date), public.suggest_standing_quantity(uuid, uuid), public.generate_invoice(uuid, date, date),
  public.customer_balance(uuid) from public, anon;
grant execute on function public.price_for(uuid, uuid, date), public.create_invite(uuid, int), public.claim_invite(text),
  public.generate_deliveries(date), public.suggest_standing_quantity(uuid, uuid), public.generate_invoice(uuid, date, date),
  public.customer_balance(uuid) to authenticated;
