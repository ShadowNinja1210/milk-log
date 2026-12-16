-- App releases: the download page, the in-app "update available" card and the /admin page read this.
-- Anyone may read published releases (they are public downloads). Only a release admin may write.

create table private.release_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
revoke all on private.release_admins from public, anon, authenticated;

create function private.is_release_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from private.release_admins where user_id = (select auth.uid())) $$;
revoke all on function private.is_release_admin() from public, anon;
grant execute on function private.is_release_admin() to authenticated;

create table public.app_releases (
  id uuid primary key default gen_random_uuid(),
  version text not null unique check (version ~ '^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}$'),
  file_path text not null,
  file_size bigint not null check (file_size > 0 and file_size <= 52428800),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  min_android text not null default '8.0' check (char_length(min_android) <= 8),
  summary_hi text not null default '' check (char_length(summary_hi) <= 400),
  summary_en text not null default '' check (char_length(summary_en) <= 400),
  major_hi text[] not null default '{}' check (cardinality(major_hi) <= 12),
  major_en text[] not null default '{}' check (cardinality(major_en) <= 12),
  minor_hi text[] not null default '{}' check (cardinality(minor_hi) <= 20),
  minor_en text[] not null default '{}' check (cardinality(minor_en) <= 20),
  required boolean not null default false,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  constraint app_releases_file_matches_version check (file_path = 'milklog-' || version || '.apk')
);

alter table public.app_releases enable row level security;

create policy app_releases_read_public on public.app_releases
  for select to anon using (published);
create policy app_releases_read on public.app_releases
  for select to authenticated using (published or (select private.is_release_admin()));
create policy app_releases_insert on public.app_releases
  for insert to authenticated with check ((select private.is_release_admin()));
create policy app_releases_update on public.app_releases
  for update to authenticated using ((select private.is_release_admin())) with check ((select private.is_release_admin()));
create policy app_releases_delete on public.app_releases
  for delete to authenticated using ((select private.is_release_admin()));

-- Public bucket for the APK files (the free plan caps one file at 50 MiB).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('releases', 'releases', true, 52428800, array['application/vnd.android.package-archive'])
on conflict (id) do nothing;

create policy releases_admin_insert on storage.objects
  for insert to authenticated with check (bucket_id = 'releases' and (select private.is_release_admin()));
create policy releases_admin_update on storage.objects
  for update to authenticated using (bucket_id = 'releases' and (select private.is_release_admin()))
  with check (bucket_id = 'releases' and (select private.is_release_admin()));
create policy releases_admin_delete on storage.objects
  for delete to authenticated using (bucket_id = 'releases' and (select private.is_release_admin()));
