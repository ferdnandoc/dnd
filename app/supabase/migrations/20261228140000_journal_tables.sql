-- Onda C (mestre): handouts, session notes and rollable tables.
--
-- campaign_journal: kind 'handout' (the DM can show it to players) or 'session_note' (DM only).
--   Players read only handouts with visible_to_players = true. Only the DM writes.
-- campaign_roll_tables: DM only. entries = [{weight, text}], rolled in the browser (lib/rollTable.ts).
--
-- ROLLBACK:
--   alter publication supabase_realtime drop table public.campaign_journal;
--   drop table public.campaign_roll_tables; drop table public.campaign_journal;

create table public.campaign_journal (
  id                 uuid primary key default gen_random_uuid(),
  campaign_id        uuid not null references public.campaigns(id) on delete cascade,
  kind               text not null check (kind in ('handout', 'session_note')),
  title              text not null check (char_length(btrim(title)) between 1 and 120),
  body               text not null default '' check (char_length(body) <= 20000),
  visible_to_players boolean not null default false,
  created_by         uuid not null references public.profiles(id),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  check (kind = 'handout' or visible_to_players = false)
);
create index campaign_journal_campaign_idx on public.campaign_journal (campaign_id, kind, created_at desc);
alter table public.campaign_journal enable row level security;

create policy "journal: dm reads all, players read shown handouts"
  on public.campaign_journal for select to authenticated
  using (
    public.is_campaign_dm(campaign_id)
    or (public.is_campaign_member(campaign_id) and kind = 'handout' and visible_to_players)
  );
create policy "journal: dm inserts" on public.campaign_journal for insert to authenticated
  with check (public.is_campaign_dm(campaign_id) and created_by = auth.uid());
create policy "journal: dm updates" on public.campaign_journal for update to authenticated
  using (public.is_campaign_dm(campaign_id)) with check (public.is_campaign_dm(campaign_id));
create policy "journal: dm deletes" on public.campaign_journal for delete to authenticated
  using (public.is_campaign_dm(campaign_id));

create or replace function public.campaign_journal_touch() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  new.campaign_id := old.campaign_id;
  new.created_by := old.created_by;
  return new;
end; $$;
create trigger campaign_journal_touch before update on public.campaign_journal
  for each row execute function public.campaign_journal_touch();

create table public.campaign_roll_tables (
  id          uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 80),
  entries     jsonb not null default '[]'::jsonb check (jsonb_typeof(entries) = 'array' and jsonb_array_length(entries) <= 200),
  created_by  uuid not null references public.profiles(id),
  created_at  timestamptz not null default now()
);
create index campaign_roll_tables_campaign_idx on public.campaign_roll_tables (campaign_id, name);
alter table public.campaign_roll_tables enable row level security;
create policy "roll tables: dm all" on public.campaign_roll_tables for all to authenticated
  using (public.is_campaign_dm(campaign_id))
  with check (public.is_campaign_dm(campaign_id));

-- Players see a shown handout appear or disappear without a reload.
alter publication supabase_realtime add table public.campaign_journal;
