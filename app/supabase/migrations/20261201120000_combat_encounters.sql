-- Combat, phase A: encounters, combatants, DM-only combatant stats, health bands
-- kept by triggers, token protection and the atomic damage/healing functions.
-- Spec: docs/superpowers/specs/2026-11-30-combate-design.md (sections 4 and 5).
--
-- Privacy model: monster hit points live in encounter_combatant_stats, which
-- only the campaign DM can read (table and realtime). Everyone who can see a
-- combatant reads encounter_combatants, which carries only a coarse
-- health_band. Player character hit points stay on the sheet.

-- 1. tokens: monster_slug and character_id --------------------------------------

alter table public.tokens
  add column monster_slug text
    constraint tokens_monster_slug_length check (monster_slug is null or char_length(monster_slug) between 1 and 120),
  add column character_id uuid references public.characters(id) on delete set null,
  add constraint tokens_monster_or_character check (monster_slug is null or character_id is null);

create index tokens_character_idx on public.tokens(character_id);

-- 2. A token can only point to a sheet of its own campaign ------------------------

create or replace function public.tokens_character_same_campaign()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.character_id is not null
     and not exists (
       select 1 from public.characters c
       where c.id = new.character_id and c.campaign_id = new.campaign_id
     ) then
    raise exception 'character must belong to the token campaign';
  end if;
  return new;
end;
$$;

create trigger tokens_character_same_campaign
  before insert or update of character_id on public.tokens
  for each row execute function public.tokens_character_same_campaign();

-- 3. A player who owns a token may only move it ------------------------------------
-- Closes the hole where the owner of an unlocked token could change label,
-- visibility, size, monster_slug or character_id through the API. The
-- current_user check lets migrations and tests (running as postgres) through.

create or replace function public.tokens_guard_owner_columns()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if current_user = 'authenticated'
     and not public.is_campaign_dm(old.campaign_id)
     and (to_jsonb(new) - 'grid_col' - 'grid_row' - 'updated_at')
         is distinct from (to_jsonb(old) - 'grid_col' - 'grid_row' - 'updated_at') then
    raise exception 'only the dm can change this token field';
  end if;
  return new;
end;
$$;

-- Named with an "a" so it fires before tokens_character_same_campaign (alphabetical order).
create trigger tokens_a_guard_owner_columns
  before update on public.tokens
  for each row execute function public.tokens_guard_owner_columns();

-- 4. Health band (mirrored by combatHealthBand in app/src/lib/combat.ts) -----------

create or replace function public.combat_health_band(p_hp int, p_hp_max int)
returns text
language sql
immutable
set search_path = public
as $$
  select case
    when p_hp is null or p_hp_max is null or p_hp_max < 1 then null
    when p_hp <= 0 then 'down'
    when p_hp >= p_hp_max then 'unhurt'
    when p_hp::bigint * 2 > p_hp_max then 'wounded'
    else 'badly_wounded'
  end;
$$;

-- 5. encounters ---------------------------------------------------------------------

create table public.encounters (
  id                   uuid primary key default gen_random_uuid(),
  campaign_id          uuid not null references public.campaigns(id) on delete cascade,
  map_id               uuid not null references public.maps(id) on delete cascade,
  status               text not null default 'active' check (status in ('active', 'ended')),
  round                int not null default 0 check (round between 0 and 9999),
  current_combatant_id uuid,  -- foreign key added after encounter_combatants exists
  created_by           uuid not null references public.profiles(id) default auth.uid(),
  created_at           timestamptz not null default now(),
  ended_at             timestamptz,
  check ((status = 'ended') = (ended_at is not null))
);

-- One active encounter per map; ended encounters stay as history.
create unique index encounters_one_active_per_map on public.encounters (map_id) where status = 'active';
create index encounters_campaign_idx on public.encounters (campaign_id);

create or replace function public.encounters_before_insert()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  -- The campaign always comes from the map, whatever the client sent.
  select m.campaign_id into new.campaign_id from public.maps m where m.id = new.map_id;
  if new.campaign_id is null then
    raise exception 'map not found';
  end if;
  new.created_by := coalesce(auth.uid(), new.created_by);
  return new;
end;
$$;

create trigger encounters_before_insert
  before insert on public.encounters
  for each row execute function public.encounters_before_insert();

create or replace function public.encounters_before_update()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.map_id is distinct from old.map_id or new.campaign_id is distinct from old.campaign_id then
    raise exception 'encounter map and campaign cannot be changed';
  end if;
  return new;
end;
$$;

create trigger encounters_before_update
  before update on public.encounters
  for each row execute function public.encounters_before_update();

-- 6. encounter_combatants (readable by whoever can see the token) -------------------

create table public.encounter_combatants (
  id               uuid primary key default gen_random_uuid(),
  encounter_id     uuid not null references public.encounters(id) on delete cascade,
  campaign_id      uuid not null references public.campaigns(id) on delete cascade,
  map_id           uuid not null references public.maps(id) on delete cascade,
  token_id         uuid not null references public.tokens(id) on delete cascade,
  monster_slug     text check (monster_slug is null or char_length(monster_slug) between 1 and 120),
  character_id     uuid references public.characters(id) on delete set null,
  initiative       int check (initiative is null or initiative between -50 and 100),
  initiative_bonus int not null default 0 check (initiative_bonus between -20 and 30),
  turn_order       int not null default 0 check (turn_order between 0 and 999),
  conditions       text[] not null default '{}'
    check (conditions <@ array[
      'blinded', 'charmed', 'deafened', 'frightened', 'grappled', 'incapacitated', 'invisible',
      'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious'
    ]::text[]),
  exhaustion       int not null default 0 check (exhaustion between 0 and 6),
  health_band      text check (health_band is null or health_band in ('unhurt', 'wounded', 'badly_wounded', 'down')),
  created_at       timestamptz not null default now(),
  check (monster_slug is null or character_id is null),
  unique (encounter_id, token_id),
  unique (id, encounter_id)  -- target of the composite FK from encounters.current_combatant_id
);

create index encounter_combatants_map_idx on public.encounter_combatants (map_id);
create index encounter_combatants_encounter_idx on public.encounter_combatants (encounter_id);
create index encounter_combatants_character_idx on public.encounter_combatants (character_id);

-- SECURITY DEFINER because it reads the sheet (hit points), which the caller may
-- not be allowed to read. The insert policy (DM only) still gates the row: it is
-- evaluated against the campaign_id this trigger copies from the encounter.
create or replace function public.encounter_combatants_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_token public.tokens;
  v_hp int;
  v_hp_max int;
begin
  select e.campaign_id, e.map_id into new.campaign_id, new.map_id
    from public.encounters e where e.id = new.encounter_id;
  if new.campaign_id is null then
    raise exception 'encounter not found';
  end if;

  select * into v_token from public.tokens t where t.id = new.token_id;
  if not found or v_token.map_id is distinct from new.map_id then
    raise exception 'token must be on the encounter map';
  end if;

  if new.monster_slug is null and new.character_id is null then
    new.monster_slug := v_token.monster_slug;
    new.character_id := v_token.character_id;
  end if;

  new.health_band := null;
  if new.character_id is not null then
    select c.hit_points_current, c.hit_points_max into v_hp, v_hp_max
      from public.characters c
     where c.id = new.character_id and c.campaign_id = new.campaign_id;
    if not found then
      raise exception 'character must belong to the encounter campaign';
    end if;
    new.health_band := public.combat_health_band(v_hp, v_hp_max);
  end if;
  return new;
end;
$$;

create trigger encounter_combatants_before_insert
  before insert on public.encounter_combatants
  for each row execute function public.encounter_combatants_before_insert();

-- health_band is written only by the triggers below, which run with
-- pg_trigger_depth() > 1 when they update this table. A direct update
-- (depth 1) keeps the old value.
create or replace function public.encounter_combatants_before_update()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.encounter_id is distinct from old.encounter_id
     or new.token_id is distinct from old.token_id
     or new.map_id is distinct from old.map_id
     or new.campaign_id is distinct from old.campaign_id
     or new.character_id is distinct from old.character_id
     or new.monster_slug is distinct from old.monster_slug then
    raise exception 'combatant encounter, token, map, campaign and identity cannot be changed';
  end if;
  if pg_trigger_depth() <= 1 then
    new.health_band := old.health_band;
  end if;
  return new;
end;
$$;

create trigger encounter_combatants_before_update
  before update on public.encounter_combatants
  for each row execute function public.encounter_combatants_before_update();

-- 7. encounters.current_combatant_id foreign key ---------------------------------------
-- Composite: the current combatant must belong to this same encounter. SET NULL
-- lists only current_combatant_id so the encounter id is never nulled.

alter table public.encounters
  add constraint encounters_current_combatant_fk
  foreign key (current_combatant_id, id) references public.encounter_combatants(id, encounter_id)
  on delete set null (current_combatant_id);

-- 8. encounter_combatant_stats (DM only) -----------------------------------------------

create table public.encounter_combatant_stats (
  combatant_id uuid primary key references public.encounter_combatants(id) on delete cascade,
  campaign_id  uuid not null references public.campaigns(id) on delete cascade,
  map_id       uuid not null references public.maps(id) on delete cascade,
  hp           int not null check (hp >= 0),
  hp_max       int not null check (hp_max between 1 and 10000),
  hp_temp      int not null default 0 check (hp_temp between 0 and 10000),
  ac           int check (ac is null or ac between 0 and 50),
  check (hp <= hp_max)
);

create index encounter_combatant_stats_map_idx on public.encounter_combatant_stats (map_id);

create or replace function public.encounter_combatant_stats_before_insert()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_character uuid;
begin
  select c.campaign_id, c.map_id, c.character_id into new.campaign_id, new.map_id, v_character
    from public.encounter_combatants c where c.id = new.combatant_id;
  if new.campaign_id is null then
    raise exception 'combatant not found';
  end if;
  if v_character is not null then
    raise exception 'player characters use the character sheet for hit points';
  end if;
  return new;
end;
$$;

create trigger encounter_combatant_stats_before_insert
  before insert on public.encounter_combatant_stats
  for each row execute function public.encounter_combatant_stats_before_insert();

create or replace function public.encounter_combatant_stats_sync_band()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  update public.encounter_combatants
     set health_band = public.combat_health_band(new.hp, new.hp_max)
   where id = new.combatant_id
     and health_band is distinct from public.combat_health_band(new.hp, new.hp_max);
  return null;
end;
$$;

create or replace function public.encounter_combatant_stats_before_update()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.combatant_id is distinct from old.combatant_id
     or new.campaign_id is distinct from old.campaign_id
     or new.map_id is distinct from old.map_id then
    raise exception 'combatant stats combatant, map and campaign cannot be changed';
  end if;
  return new;
end;
$$;

create trigger encounter_combatant_stats_before_update
  before update on public.encounter_combatant_stats
  for each row execute function public.encounter_combatant_stats_before_update();

create trigger encounter_combatant_stats_sync_band
  after insert or update of hp, hp_max on public.encounter_combatant_stats
  for each row execute function public.encounter_combatant_stats_sync_band();

-- 9. Sheet hit points keep the combatant band current -----------------------------------
-- SECURITY DEFINER because the player who changes their own hit points cannot
-- write to encounter_combatants. The body only touches health_band.

create or replace function public.characters_sync_health_band()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.encounter_combatants ec
     set health_band = public.combat_health_band(new.hit_points_current, new.hit_points_max)
    from public.encounters e
   where ec.character_id = new.id
     and e.id = ec.encounter_id
     and e.status = 'active'
     and ec.campaign_id = new.campaign_id
     and ec.health_band is distinct from public.combat_health_band(new.hit_points_current, new.hit_points_max);
  return null;
end;
$$;

create trigger characters_sync_health_band
  after update of hit_points_current, hit_points_max on public.characters
  for each row execute function public.characters_sync_health_band();

-- Trigger functions only run as triggers, never through a direct RPC call.
revoke execute on function public.tokens_character_same_campaign() from public, anon, authenticated;
revoke execute on function public.tokens_guard_owner_columns() from public, anon, authenticated;
revoke execute on function public.encounters_before_insert() from public, anon, authenticated;
revoke execute on function public.encounters_before_update() from public, anon, authenticated;
revoke execute on function public.encounter_combatants_before_insert() from public, anon, authenticated;
revoke execute on function public.encounter_combatants_before_update() from public, anon, authenticated;
revoke execute on function public.encounter_combatant_stats_before_insert() from public, anon, authenticated;
revoke execute on function public.encounter_combatant_stats_before_update() from public, anon, authenticated;
revoke execute on function public.encounter_combatant_stats_sync_band() from public, anon, authenticated;
revoke execute on function public.characters_sync_health_band() from public, anon, authenticated;

-- 10. Row level security -----------------------------------------------------------------

alter table public.encounters enable row level security;
alter table public.encounter_combatants enable row level security;
alter table public.encounter_combatant_stats enable row level security;

create policy "members read encounters"
  on public.encounters for select
  to authenticated
  using (public.is_campaign_member(campaign_id));

create policy "dm manages encounters"
  on public.encounters for all
  to authenticated
  using (public.is_campaign_dm(campaign_id))
  with check (public.is_campaign_dm(campaign_id));

create policy "dm manages combatants"
  on public.encounter_combatants for all
  to authenticated
  using (public.is_campaign_dm(campaign_id))
  with check (public.is_campaign_dm(campaign_id));

-- The subquery runs with the caller's RLS on tokens: a combatant whose token the
-- player cannot see (hidden token) is hidden as well.
create policy "members read visible combatants"
  on public.encounter_combatants for select
  to authenticated
  using (
    public.is_campaign_member(campaign_id)
    and exists (select 1 from public.tokens t where t.id = token_id)
  );

-- The only policy on the stats table: players never read monster hit points.
create policy "dm manages combatant stats"
  on public.encounter_combatant_stats for all
  to authenticated
  using (public.is_campaign_dm(campaign_id))
  with check (public.is_campaign_dm(campaign_id));

revoke all on table public.encounters, public.encounter_combatants, public.encounter_combatant_stats
  from anon, authenticated;
grant select, insert, update, delete
  on table public.encounters, public.encounter_combatants, public.encounter_combatant_stats
  to authenticated;

-- 11. Functions (SECURITY INVOKER: the table policies keep deciding who may do what) ------

create or replace function public.open_encounter(p_map_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_campaign uuid;
  v_id uuid;
begin
  select m.campaign_id into v_campaign from public.maps m where m.id = p_map_id;
  if v_campaign is null or not public.is_campaign_dm(v_campaign) then
    raise exception 'not the campaign dm';
  end if;

  select e.id into v_id from public.encounters e where e.map_id = p_map_id and e.status = 'active';
  if found then
    return v_id;
  end if;

  begin
    insert into public.encounters (campaign_id, map_id) values (v_campaign, p_map_id) returning id into v_id;
  exception when unique_violation then
    -- A concurrent call created it first.
    select e.id into v_id from public.encounters e where e.map_id = p_map_id and e.status = 'active';
    return v_id;
  end;

  insert into public.encounter_combatants (encounter_id, token_id, turn_order)
  select v_id, t.id, (row_number() over (order by t.created_at, t.id) - 1)::int
    from public.tokens t
   where t.map_id = p_map_id
     and (t.kind in ('player', 'monster', 'npc') or t.monster_slug is not null or t.character_id is not null)
   order by t.created_at, t.id;

  insert into public.encounter_combatant_stats (combatant_id, hp, hp_max, ac)
  select ec.id,
         least(m.hit_points, 10000),
         least(m.hit_points, 10000),
         case when m.armor_class between 0 and 50 then m.armor_class end
    from public.encounter_combatants ec
    join public.compendium_monsters m on m.slug = ec.monster_slug
   where ec.encounter_id = v_id
     and m.hit_points >= 1;

  return v_id;
end;
$$;

create or replace function public.combat_set_initiatives(p_encounter_id uuid, p_entries jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_campaign uuid;
  v_entry jsonb;
begin
  select e.campaign_id into v_campaign from public.encounters e where e.id = p_encounter_id;
  if v_campaign is null or not public.is_campaign_dm(v_campaign) then
    raise exception 'not the campaign dm';
  end if;

  if p_entries is null or jsonb_typeof(p_entries) <> 'array'
     or jsonb_array_length(p_entries) < 1 or jsonb_array_length(p_entries) > 200 then
    raise exception 'invalid entries';
  end if;

  for v_entry in select value from jsonb_array_elements(p_entries) loop
    if jsonb_typeof(v_entry) <> 'object'
       or jsonb_typeof(v_entry->'id') is distinct from 'string'
       or (v_entry->>'id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or jsonb_typeof(v_entry->'initiative_bonus') is distinct from 'number'
       or (v_entry->>'initiative_bonus') !~ '^-?[0-9]{1,6}$'
       or jsonb_typeof(v_entry->'turn_order') is distinct from 'number'
       or (v_entry->>'turn_order') !~ '^-?[0-9]{1,6}$'
       or coalesce(jsonb_typeof(v_entry->'initiative'), 'missing') not in ('number', 'null')
       or (jsonb_typeof(v_entry->'initiative') = 'number' and (v_entry->>'initiative') !~ '^-?[0-9]{1,6}$') then
      raise exception 'invalid entries';
    end if;
    update public.encounter_combatants
       set initiative = (v_entry->>'initiative')::int,
           initiative_bonus = (v_entry->>'initiative_bonus')::int,
           turn_order = (v_entry->>'turn_order')::int
     where id = (v_entry->>'id')::uuid
       and encounter_id = p_encounter_id;
    if not found then
      raise exception 'combatant not in encounter';
    end if;
  end loop;
end;
$$;

-- Damage, healing and temporary hit points are single UPDATE statements that read
-- the stored values, so two concurrent calls (DM and player) add up instead of
-- overwriting each other. In an UPDATE the SET expressions see the old row.
create or replace function public.combat_apply_damage(p_combatant_id uuid, p_amount int)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_character uuid;
  v_hp int;
  v_max int;
  v_temp int;
begin
  if p_amount is null or p_amount < 0 or p_amount > 100000 then
    raise exception 'invalid amount';
  end if;

  select c.character_id into v_character from public.encounter_combatants c where c.id = p_combatant_id;
  if not found then
    raise exception 'not allowed or no hit points';
  end if;

  if v_character is not null then
    update public.characters
       set hit_points_temp = greatest(hit_points_temp - p_amount, 0),
           hit_points_current = greatest(hit_points_current - greatest(p_amount - hit_points_temp, 0), 0)
     where id = v_character
    returning hit_points_current, hit_points_max, hit_points_temp into v_hp, v_max, v_temp;
  else
    update public.encounter_combatant_stats
       set hp_temp = greatest(hp_temp - p_amount, 0),
           hp = greatest(hp - greatest(p_amount - hp_temp, 0), 0)
     where combatant_id = p_combatant_id
    returning hp, hp_max, hp_temp into v_hp, v_max, v_temp;
  end if;
  if not found then
    raise exception 'not allowed or no hit points';
  end if;

  return jsonb_build_object('hp', v_hp, 'hp_max', v_max, 'hp_temp', v_temp);
end;
$$;

create or replace function public.combat_apply_healing(p_combatant_id uuid, p_amount int)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_character uuid;
  v_hp int;
  v_max int;
  v_temp int;
begin
  if p_amount is null or p_amount < 0 or p_amount > 100000 then
    raise exception 'invalid amount';
  end if;

  select c.character_id into v_character from public.encounter_combatants c where c.id = p_combatant_id;
  if not found then
    raise exception 'not allowed or no hit points';
  end if;

  if v_character is not null then
    -- greatest(): healing never lowers a sheet that is already above its maximum.
    update public.characters
       set hit_points_current = greatest(hit_points_current, least(hit_points_current + p_amount, hit_points_max))
     where id = v_character
    returning hit_points_current, hit_points_max, hit_points_temp into v_hp, v_max, v_temp;
  else
    update public.encounter_combatant_stats
       set hp = least(hp + p_amount, hp_max)
     where combatant_id = p_combatant_id
    returning hp, hp_max, hp_temp into v_hp, v_max, v_temp;
  end if;
  if not found then
    raise exception 'not allowed or no hit points';
  end if;

  return jsonb_build_object('hp', v_hp, 'hp_max', v_max, 'hp_temp', v_temp);
end;
$$;

create or replace function public.combat_set_temp_hp(p_combatant_id uuid, p_value int)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_character uuid;
  v_hp int;
  v_max int;
  v_temp int;
begin
  if p_value is null or p_value < 0 or p_value > 10000 then
    raise exception 'invalid amount';
  end if;

  select c.character_id into v_character from public.encounter_combatants c where c.id = p_combatant_id;
  if not found then
    raise exception 'not allowed or no hit points';
  end if;

  if v_character is not null then
    update public.characters
       set hit_points_temp = p_value
     where id = v_character
    returning hit_points_current, hit_points_max, hit_points_temp into v_hp, v_max, v_temp;
  else
    update public.encounter_combatant_stats
       set hp_temp = p_value
     where combatant_id = p_combatant_id
    returning hp, hp_max, hp_temp into v_hp, v_max, v_temp;
  end if;
  if not found then
    raise exception 'not allowed or no hit points';
  end if;

  return jsonb_build_object('hp', v_hp, 'hp_max', v_max, 'hp_temp', v_temp);
end;
$$;

revoke all on function public.combat_health_band(int, int) from public, anon;
revoke all on function public.open_encounter(uuid) from public, anon;
revoke all on function public.combat_set_initiatives(uuid, jsonb) from public, anon;
revoke all on function public.combat_apply_damage(uuid, int) from public, anon;
revoke all on function public.combat_apply_healing(uuid, int) from public, anon;
revoke all on function public.combat_set_temp_hp(uuid, int) from public, anon;
grant execute on function public.combat_health_band(int, int) to authenticated;
grant execute on function public.open_encounter(uuid) to authenticated;
grant execute on function public.combat_set_initiatives(uuid, jsonb) to authenticated;
grant execute on function public.combat_apply_damage(uuid, int) to authenticated;
grant execute on function public.combat_apply_healing(uuid, int) to authenticated;
grant execute on function public.combat_set_temp_hp(uuid, int) to authenticated;

-- 12. Realtime ---------------------------------------------------------------------------------

alter publication supabase_realtime add table
  public.encounters, public.encounter_combatants, public.encounter_combatant_stats;
