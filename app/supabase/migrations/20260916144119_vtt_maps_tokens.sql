create table public.maps (
  id                  uuid primary key default gen_random_uuid(),
  campaign_id         uuid not null references public.campaigns(id) on delete cascade,
  name                text not null,
  image_path          text not null,               -- object path in the 'maps' storage bucket
  grid_cols           int not null default 20,
  grid_rows           int not null default 20,
  grid_cell_size_px   int not null default 64,
  fog_enabled         boolean not null default true,
  fog_revealed_cells  jsonb not null default '[]', -- [[col,row], ...] revealed to players
  created_by          uuid not null references public.profiles(id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index maps_campaign_idx on public.maps(campaign_id);

create table public.tokens (
  id             uuid primary key default gen_random_uuid(),
  map_id         uuid not null references public.maps(id) on delete cascade,
  campaign_id    uuid not null references public.campaigns(id) on delete cascade,
  kind           text not null default 'custom' check (kind in ('player', 'monster', 'npc', 'custom')),
  label          text not null,
  image_path     text,                    -- object path in the 'tokens' bucket; null -> colored circle w/ initial
  color          text not null default '#3b82f6',
  grid_col       int not null default 0,
  grid_row       int not null default 0,
  size_cells     int not null default 1,  -- e.g. 2 for a Large creature on a 2x2 footprint
  locked         boolean not null default false,   -- true = only the DM can move it
  owner_user_id  uuid references public.profiles(id),  -- player who may drag this token when unlocked
  created_by     uuid not null references public.profiles(id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index tokens_map_idx on public.tokens(map_id);

alter table public.maps enable row level security;
alter table public.tokens enable row level security;

create policy "members can see campaign maps"
  on public.maps for select
  to authenticated
  using (public.is_campaign_member(campaign_id));

create policy "dm manages maps"
  on public.maps for all
  to authenticated
  using (public.is_campaign_dm(campaign_id))
  with check (public.is_campaign_dm(campaign_id));

create policy "members can see campaign tokens"
  on public.tokens for select
  to authenticated
  using (public.is_campaign_member(campaign_id));

create policy "dm manages tokens"
  on public.tokens for all
  to authenticated
  using (public.is_campaign_dm(campaign_id))
  with check (public.is_campaign_dm(campaign_id));

-- Players may drag their own token while it isn't locked by the DM.
create policy "owner can move their unlocked token"
  on public.tokens for update
  to authenticated
  using (owner_user_id = auth.uid() and locked = false)
  with check (owner_user_id = auth.uid());
