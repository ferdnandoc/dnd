alter table public.profiles add column is_site_admin boolean not null default false;

-- Seed the site owner. Anyone else needing admin access is promoted the
-- same way, by hand, later - there is no self-service signup for this role.
update public.profiles set is_site_admin = true where email = 'fernandocardoso1009@gmail.com';

create or replace function public.is_site_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce((select is_site_admin from public.profiles where id = auth.uid()), false);
$$;

revoke execute on function public.is_site_admin() from public, anon;
grant execute on function public.is_site_admin() to authenticated;

-- Raw Markdown sources (rulebooks, adventures, ...) the site admin manages.
-- This is intentionally separate from the campaign-scoped tables: it's a
-- site-wide resource, not owned by any one campaign.
create table public.compendium_sources (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  kind         text not null default 'other' check (kind in ('book', 'adventure', 'other')),
  file_path    text not null,               -- object path in the private 'compendium' bucket
  uploaded_by  uuid not null references public.profiles(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

alter table public.compendium_sources enable row level security;

create policy "site admin manages compendium sources"
  on public.compendium_sources for all
  to authenticated
  using (public.is_site_admin())
  with check (public.is_site_admin());

-- Private bucket - these may be the admin's personally-owned copies of
-- commercial books, not something to serve publicly like maps/token art.
insert into storage.buckets (id, name, public)
values ('compendium', 'compendium', false)
on conflict (id) do nothing;

create policy "site admin manages compendium files"
  on storage.objects for all
  to authenticated
  using (bucket_id = 'compendium' and public.is_site_admin())
  with check (bucket_id = 'compendium' and public.is_site_admin());
