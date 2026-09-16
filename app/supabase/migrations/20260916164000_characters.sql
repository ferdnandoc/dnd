create table public.characters (
  id                  uuid primary key default gen_random_uuid(),
  campaign_id         uuid not null references public.campaigns(id) on delete cascade,
  owner_user_id       uuid not null references public.profiles(id),
  name                text not null,
  race                text,
  class               text,
  level               int not null default 1,
  background          text,
  alignment           text,
  str_score           int not null default 10,
  dex_score           int not null default 10,
  con_score           int not null default 10,
  int_score           int not null default 10,
  wis_score           int not null default 10,
  cha_score           int not null default 10,
  armor_class         int,
  hit_points_max      int not null default 0,
  hit_points_current  int not null default 0,
  speed               int not null default 30,
  proficiency_bonus   int not null default 2,
  notes               text not null default '',
  created_by          uuid not null references public.profiles(id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index characters_campaign_idx on public.characters(campaign_id);
create index characters_owner_idx on public.characters(owner_user_id);

alter table public.characters enable row level security;

-- Only the owning player and the campaign's DM can ever see a sheet -
-- not even other players in the same campaign.
create policy "owner or dm can view a character"
  on public.characters for select
  to authenticated
  using (owner_user_id = auth.uid() or public.is_campaign_dm(campaign_id));

create policy "dm or the owning member can create a character"
  on public.characters for insert
  to authenticated
  with check (
    public.is_campaign_dm(campaign_id)
    or (owner_user_id = auth.uid() and public.is_campaign_member(campaign_id))
  );

create policy "owner or dm can update a character"
  on public.characters for update
  to authenticated
  using (owner_user_id = auth.uid() or public.is_campaign_dm(campaign_id))
  with check (owner_user_id = auth.uid() or public.is_campaign_dm(campaign_id));

create policy "dm can delete a character"
  on public.characters for delete
  to authenticated
  using (public.is_campaign_dm(campaign_id));
