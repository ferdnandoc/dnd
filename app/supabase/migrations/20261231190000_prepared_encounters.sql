-- Prepared encounters (drafts): the game master prepares an encounter before the session.
-- Design: docs/superpowers/specs/2026-12-04-encontros-preparados-design.md (owner decisions Q1, Q7, Q8).
--
-- WHAT THIS ADDS
--   1. public.prepared_encounters: one row per draft (name, notes, monsters jsonb, hp mode,
--      order, map). Game master only (RLS), anon has no grant, NOT in the realtime publication.
--   2. public.prepared_encounter_tokens: link table (token_id -> draft). A draft already
--      puts its monsters on the map as HIDDEN tokens (visible_to_players = false): the "game
--      master layer" (owner decision Q1). Players only see them when the game master reveals
--      them with the current tools.
--   3. public.sync_prepared_encounter_tokens(p_id): SECURITY INVOKER; rebuilds the hidden
--      tokens of one draft from its monsters jsonb, in one transaction. It opens NO encounter
--      (it reuses the token insert of add_encounter_monsters, nothing else).
--
-- HOW HIDDEN TOKENS ARE TIED TO A DRAFT (chosen design)
--   A link table instead of a new column on the busy `tokens` table (no change to tokens, to
--   its policies, triggers, realtime payload or generated types):
--     prepared_encounter_tokens(token_id pk -> tokens ON DELETE CASCADE,
--                               prepared_encounter_id -> prepared_encounters ON DELETE CASCADE)
--   * Deleting a MAP: tokens go with it (existing tokens.map_id cascade), the link rows go with
--     the tokens, and the draft stays with map_id = NULL (ON DELETE SET NULL, owner decision
--     Q7). Monsters, positions and notes live in the jsonb, so nothing is lost.
--   * Deleting a DRAFT: a BEFORE DELETE trigger deletes its linked tokens (a plain cascade
--     would only remove the link rows, not the tokens). It skips tokens that already have a
--     combatant, so a started encounter is never torn down by deleting its draft.
--   * Deleting one hidden token by hand: the link row goes with it; the jsonb still has the
--     entry, and the next sync recreates it.
--   The jsonb is the source of truth; the tokens are a projection that sync rebuilds.
--
-- KNOWN INTERACTION (not touched here, on purpose): open_encounter() enrolls EVERY token of
-- the map with kind monster/npc/player or a monster_slug, so hidden draft tokens would join
-- an encounter opened on the same map. The Start function / open_encounter must skip tokens
-- listed in prepared_encounter_tokens (or release them: delete their link row at Start).
--
-- PRIVACY: players cannot read prepared_encounters or the link table (no policy for them).
-- Notes never reach tables players read. A token label is public once the token is revealed.
--
-- ROLLBACK (a new migration <ts>_revert_prepared_encounters.sql, as postgres, one transaction;
-- it deletes every draft, but the hidden tokens already on maps stay as ordinary hidden tokens):
--   begin;
--   drop function public.sync_prepared_encounter_tokens(uuid);
--   drop table public.prepared_encounter_tokens;
--   drop table public.prepared_encounters;
--   drop function public.prepared_encounters_release_tokens();
--   drop function public.prepared_encounters_validate();
--   drop function public.prepared_encounters_touch();
--   commit;

create table public.prepared_encounters (
  id                    uuid primary key default gen_random_uuid(),
  campaign_id           uuid not null references public.campaigns(id) on delete cascade,
  map_id                uuid references public.maps(id) on delete set null,
  name                  text not null check (char_length(btrim(name)) between 1 and 80),
  notes                 text not null default '' check (char_length(notes) <= 5000),
  -- One element per token: {monster_slug, label, grid_col, grid_row}. Quantity on screen is
  -- the count per slug. HP is NOT stored: it is computed at Start from hp_mode.
  monsters              jsonb not null default '[]'
                          check (jsonb_typeof(monsters) = 'array' and jsonb_array_length(monsters) <= 50),
  hp_mode               text not null default 'average' check (hp_mode in ('average', 'rolled')),
  sort_order            int not null default 0 check (sort_order between 0 and 100000),
  last_started_at       timestamptz,
  started_encounter_id  uuid,  -- no FK: the encounter may be deleted later, this is only a reference
  created_by            uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create index prepared_encounters_campaign_idx on public.prepared_encounters(campaign_id, sort_order);
create index prepared_encounters_map_idx on public.prepared_encounters(map_id);

create table public.prepared_encounter_tokens (
  token_id               uuid primary key references public.tokens(id) on delete cascade,
  prepared_encounter_id  uuid not null references public.prepared_encounters(id) on delete cascade
);

create index prepared_encounter_tokens_draft_idx on public.prepared_encounter_tokens(prepared_encounter_id);

-- Triggers -----------------------------------------------------------------------------------
-- SECURITY INVOKER on purpose: the policies below decide who may write; these only validate.

create or replace function public.prepared_encounters_touch()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.prepared_encounters_validate()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_item jsonb;
  v_label text;
  v_col numeric;
  v_row numeric;
begin
  if tg_op = 'UPDATE' and new.campaign_id is distinct from old.campaign_id then
    raise exception 'campaign cannot change';
  end if;

  if new.map_id is not null
     and not exists (select 1 from public.maps m where m.id = new.map_id and m.campaign_id = new.campaign_id) then
    raise exception 'map must belong to the campaign';
  end if;

  for v_item in select value from jsonb_array_elements(new.monsters) loop
    if jsonb_typeof(v_item) <> 'object'
       or jsonb_typeof(v_item -> 'monster_slug') is distinct from 'string'
       or jsonb_typeof(v_item -> 'label') is distinct from 'string'
       or jsonb_typeof(v_item -> 'grid_col') is distinct from 'number'
       or jsonb_typeof(v_item -> 'grid_row') is distinct from 'number' then
      raise exception 'invalid monsters';
    end if;
    v_label := btrim(v_item ->> 'label');
    v_col := (v_item ->> 'grid_col')::numeric;
    v_row := (v_item ->> 'grid_row')::numeric;
    if char_length(v_label) not between 1 and 80
       or v_label ~ '[[:cntrl:]]'
       or char_length(v_item ->> 'monster_slug') not between 1 and 120
       or v_col <> trunc(v_col) or v_col not between 0 and 999
       or v_row <> trunc(v_row) or v_row not between 0 and 999 then
      raise exception 'invalid monsters';
    end if;
    if not exists (select 1 from public.compendium_monsters cm where cm.slug = v_item ->> 'monster_slug') then
      raise exception 'unknown monster %', v_item ->> 'monster_slug';
    end if;
  end loop;

  return new;
end;
$$;

-- Deleting a draft deletes its hidden tokens, except those already in an encounter.
create or replace function public.prepared_encounters_release_tokens()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  delete from public.tokens t
   where t.id in (select l.token_id from public.prepared_encounter_tokens l where l.prepared_encounter_id = old.id)
     and not exists (select 1 from public.encounter_combatants ec where ec.token_id = t.id);
  return old;
end;
$$;

create trigger prepared_encounters_touch_updated_at
  before update on public.prepared_encounters
  for each row execute function public.prepared_encounters_touch();

create trigger prepared_encounters_validate_row
  before insert or update on public.prepared_encounters
  for each row execute function public.prepared_encounters_validate();

create trigger prepared_encounters_release_tokens_before_delete
  before delete on public.prepared_encounters
  for each row execute function public.prepared_encounters_release_tokens();

revoke all on function public.prepared_encounters_touch() from public, anon;
revoke all on function public.prepared_encounters_validate() from public, anon;
revoke all on function public.prepared_encounters_release_tokens() from public, anon;

-- RLS: game master only, every operation ----------------------------------------------------

alter table public.prepared_encounters enable row level security;
alter table public.prepared_encounter_tokens enable row level security;

create policy "dm manages prepared encounters"
  on public.prepared_encounters for all
  to authenticated
  using (public.is_campaign_dm(campaign_id))
  with check (public.is_campaign_dm(campaign_id));

create policy "dm manages prepared encounter tokens"
  on public.prepared_encounter_tokens for all
  to authenticated
  using (exists (select 1 from public.prepared_encounters p
                  where p.id = prepared_encounter_id and public.is_campaign_dm(p.campaign_id)))
  with check (exists (select 1 from public.prepared_encounters p
                       where p.id = prepared_encounter_id and public.is_campaign_dm(p.campaign_id)));

revoke all on public.prepared_encounters from anon, authenticated;
revoke all on public.prepared_encounter_tokens from anon, authenticated;
grant select, insert, update, delete on public.prepared_encounters to authenticated;
grant select, insert, update, delete on public.prepared_encounter_tokens to authenticated;

-- Materialize the hidden tokens ----------------------------------------------------------------
-- Rebuilds the hidden tokens of a draft from its monsters jsonb. Returns the new token ids.
-- SECURITY INVOKER: the tokens policies (game master only) and their triggers (size, monster
-- pack guard, same campaign) keep deciding what is allowed. Refuses when a linked token is
-- already a combatant (an encounter is running with it).

create or replace function public.sync_prepared_encounter_tokens(p_id uuid)
returns setof uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_draft public.prepared_encounters;
  v_item jsonb;
  v_monster public.compendium_monsters;
  v_token uuid;
begin
  select * into v_draft from public.prepared_encounters p where p.id = p_id;
  if not found or not public.is_campaign_dm(v_draft.campaign_id) then
    raise exception 'not the campaign dm';
  end if;
  if v_draft.map_id is null then
    raise exception 'prepared encounter has no map';
  end if;
  if exists (
    select 1 from public.prepared_encounter_tokens l
      join public.encounter_combatants ec on ec.token_id = l.token_id
     where l.prepared_encounter_id = p_id) then
    raise exception 'prepared encounter is already in an encounter';
  end if;

  delete from public.tokens t
   where t.id in (select l.token_id from public.prepared_encounter_tokens l where l.prepared_encounter_id = p_id);

  for v_item in select value from jsonb_array_elements(v_draft.monsters) loop
    select * into v_monster from public.compendium_monsters m where m.slug = v_item ->> 'monster_slug';
    if not found then
      raise exception 'unknown monster %', v_item ->> 'monster_slug';
    end if;

    insert into public.tokens
      (map_id, campaign_id, kind, label, color, grid_col, grid_row, creature_size,
       monster_slug, visible_to_players, created_by)
    values
      (v_draft.map_id, v_draft.campaign_id, 'monster', btrim(v_item ->> 'label'), '#dc2626',
       (v_item ->> 'grid_col')::int, (v_item ->> 'grid_row')::int, v_monster.size,
       v_monster.slug, false, auth.uid())
    returning id into v_token;

    insert into public.prepared_encounter_tokens (token_id, prepared_encounter_id) values (v_token, p_id);
    return next v_token;
  end loop;
end;
$$;

revoke all on function public.sync_prepared_encounter_tokens(uuid) from public, anon;
grant execute on function public.sync_prepared_encounter_tokens(uuid) to authenticated;
