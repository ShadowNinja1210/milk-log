create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;

-- Global settings (single row)
create table public.settings (
  id int primary key default 1 check (id = 1),
  cutoff_time time not null default '21:00',
  cutoff_days_before int not null default 1 check (cutoff_days_before between 0 and 3),
  billing_cycle_start_day int not null default 1 check (billing_cycle_start_day between 1 and 28),
  timezone text not null default 'Asia/Kolkata',
  updated_at timestamptz not null default now()
);
insert into public.settings (id) values (1);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  flat_no text not null check (length(trim(flat_no)) > 0),
  phone text,
  address_notes text,
  route_order int not null default 0,
  cutoff_time time,
  cutoff_days_before int check (cutoff_days_before between 0 and 3),
  billing_cycle_start_day int check (billing_cycle_start_day between 1 and 28),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index customers_identity_uq on public.customers (lower(trim(name)), lower(trim(flat_no)));

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  unit text not null default 'L' check (length(trim(unit)) > 0),
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index products_name_uq on public.products (lower(trim(name)));

-- customer_id null = global price
create table public.prices (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete cascade,
  price numeric(10,2) not null check (price >= 0),
  effective_from date not null,
  created_at timestamptz not null default now()
);
create unique index prices_uq on public.prices (product_id, coalesce(customer_id, '00000000-0000-0000-0000-000000000000'::uuid), effective_from);
create index prices_customer_idx on public.prices (customer_id);

create table public.standing_orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  quantity numeric(8,3) not null check (quantity >= 0),
  paused_from date,
  paused_until date,
  created_at timestamptz not null default now(),
  unique (customer_id, product_id)
);
create index standing_orders_product_idx on public.standing_orders (product_id);

create table public.deliveries (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  delivery_date date not null,
  quantity numeric(8,3) not null check (quantity >= 0),
  source text not null default 'milkman' check (source in ('auto','customer','milkman')),
  status text not null default 'not_reviewed' check (status in ('not_reviewed','approved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (customer_id, product_id, delivery_date)
);
create index deliveries_date_idx on public.deliveries (delivery_date);
create index deliveries_product_idx on public.deliveries (product_id);

create table public.delivery_history (
  id bigint generated always as identity primary key,
  delivery_id uuid not null references public.deliveries(id) on delete cascade,
  changed_by uuid,
  actor_role text not null,
  old_quantity numeric(8,3),
  new_quantity numeric(8,3),
  old_status text,
  new_status text,
  changed_at timestamptz not null default now()
);
create index delivery_history_delivery_idx on public.delivery_history (delivery_id, changed_at);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete restrict,
  amount numeric(10,2) not null check (amount > 0),
  paid_on date not null default current_date,
  method text not null default 'cash' check (method in ('cash','upi','other')),
  note text,
  created_at timestamptz not null default now()
);
create index payments_customer_idx on public.payments (customer_id, paid_on);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete restrict,
  period_start date not null,
  period_end date not null,
  subtotal numeric(12,2) not null,
  lines jsonb not null default '[]'::jsonb,
  unreviewed_count int not null default 0,
  created_at timestamptz not null default now(),
  check (period_end >= period_start),
  unique (customer_id, period_start)
);

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('milkman','customer')),
  customer_id uuid references public.customers(id) on delete cascade,
  created_at timestamptz not null default now(),
  check ((role = 'customer') = (customer_id is not null))
);
create index profiles_customer_idx on public.profiles (customer_id);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  code_hash bytea not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by uuid references auth.users(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index invites_customer_idx on public.invites (customer_id);

create table public.invite_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  attempted_at timestamptz not null default now()
);
create index invite_attempts_idx on public.invite_attempts (user_id, attempted_at);
create index invite_attempts_time_idx on public.invite_attempts (attempted_at);
