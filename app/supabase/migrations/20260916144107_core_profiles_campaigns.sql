-- Profiles: 1:1 shadow of auth.users, populated automatically on signup.
create table public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  email        text not null,
  display_name text not null,
  created_at   timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles are readable by any authenticated user"
  on public.profiles for select
  to authenticated
  using (true);

create policy "users can update their own profile"
  on public.profiles for update
  to authenticated
  using (id = auth.uid());

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', new.email));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Campaigns & membership -----------------------------------------------------

create table public.campaigns (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  dm_user_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.campaign_members (
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  role        text not null default 'player' check (role in ('dm', 'player')),
  joined_at   timestamptz not null default now(),
  primary key (campaign_id, user_id)
);

create or replace function public.is_campaign_member(p_campaign_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.campaign_members
    where campaign_id = p_campaign_id and user_id = auth.uid()
  );
$$;

create or replace function public.is_campaign_dm(p_campaign_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.campaign_members
    where campaign_id = p_campaign_id and user_id = auth.uid() and role = 'dm'
  );
$$;

-- Auto-enrolls the creator of a campaign as its DM member.
create or replace function public.handle_new_campaign()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.campaign_members (campaign_id, user_id, role)
  values (new.id, new.dm_user_id, 'dm');
  return new;
end;
$$;

create trigger on_campaign_created
  after insert on public.campaigns
  for each row execute function public.handle_new_campaign();

alter table public.campaigns enable row level security;
alter table public.campaign_members enable row level security;

create policy "members can see their campaigns"
  on public.campaigns for select
  to authenticated
  using (public.is_campaign_member(id));

create policy "authenticated users can create campaigns for themselves"
  on public.campaigns for insert
  to authenticated
  with check (dm_user_id = auth.uid());

create policy "dm can update or delete their campaign"
  on public.campaigns for update
  to authenticated
  using (public.is_campaign_dm(id));

create policy "dm can delete their campaign"
  on public.campaigns for delete
  to authenticated
  using (public.is_campaign_dm(id));

create policy "members can see the roster"
  on public.campaign_members for select
  to authenticated
  using (public.is_campaign_member(campaign_id));

-- MVP invite flow: anyone signed in who knows the campaign id can join as a player.
create policy "authenticated users can join a campaign as player"
  on public.campaign_members for insert
  to authenticated
  with check (user_id = auth.uid() and role = 'player');

create policy "dm can remove members"
  on public.campaign_members for delete
  to authenticated
  using (public.is_campaign_dm(campaign_id));
