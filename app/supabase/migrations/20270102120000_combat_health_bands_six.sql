-- Combat health bands: from 4 to 6 categories.
--
-- What: encounter_combatants.health_band moves from unhurt / wounded / badly_wounded / down
-- to healthy / injured / bloodied / near_death / dead / unconscious.
--   healthy     hp >= 90% of max (includes full)
--   injured     50% (inclusive) up to 90%
--   bloodied    20% (inclusive) up to 50%
--   near_death  above 0 and below 20%
--   dead        0 hp and the combatant is a monster or NPC
--   unconscious 0 hp and the combatant is a player character
-- Why: players only ever see this band (the exact monster hit points stay in
-- encounter_combatant_stats, readable by the game master only), and the old 4 bands were too
-- coarse. At 0 hp the band now depends on who the combatant is, so the function gains an
-- is_pc argument.
--
-- Additive and transitional: the CHECK accepts the 4 old values as well as the 6 new ones, so
-- a client still running the old code does not break while this rolls out. The function only
-- ever writes the new values, and the backfill below rewrites every existing row. A later
-- migration can drop the old values from the CHECK.
--
-- Unchanged on purpose: no new SECURITY DEFINER function (the two existing definer trigger
-- functions are re-declared with the same attribute), no RLS policy, no table grant, no
-- replica identity. Mirrored by combatHealthBand in app/src/lib/combat.ts.

-- 1. CHECK constraint -----------------------------------------------------------------

set local lock_timeout = '5s';

alter table public.encounter_combatants
  drop constraint if exists encounter_combatants_health_band_check;

alter table public.encounter_combatants
  add constraint encounter_combatants_health_band_check
  check (health_band is null or health_band in (
    'healthy', 'injured', 'bloodied', 'near_death', 'dead', 'unconscious',
    -- legacy, accepted only during the transition
    'unhurt', 'wounded', 'badly_wounded', 'down'
  ));

-- 2. Band function ----------------------------------------------------------------------
-- New 3-argument form (SECURITY INVOKER, like the old one). Integer math, no rounding.

create or replace function public.combat_health_band(p_hp int, p_hp_max int, p_is_pc boolean)
returns text
language sql
immutable
set search_path = public
as $$
  select case
    when p_hp is null or p_hp_max is null or p_hp_max < 1 then null
    when p_hp <= 0 then case when coalesce(p_is_pc, false) then 'unconscious' else 'dead' end
    when p_hp::bigint * 10 >= p_hp_max::bigint * 9 then 'healthy'
    when p_hp::bigint * 2 >= p_hp_max then 'injured'
    when p_hp::bigint * 5 >= p_hp_max then 'bloodied'
    else 'near_death'
  end;
$$;

-- The 2-argument form keeps working and means "monster or NPC".
create or replace function public.combat_health_band(p_hp int, p_hp_max int)
returns text
language sql
immutable
set search_path = public
as $$
  select public.combat_health_band(p_hp, p_hp_max, false);
$$;

-- Same grants as the existing 2-argument function.
revoke all on function public.combat_health_band(int, int, boolean) from public, anon;
grant execute on function public.combat_health_band(int, int, boolean) to authenticated;

-- 3. Triggers pass who the combatant is ---------------------------------------------------
-- Bodies are identical to 20261201120000_combat_encounters.sql except for the band call.

-- SECURITY DEFINER, as before: it reads the sheet, which the caller may not be allowed to read.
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
    new.health_band := public.combat_health_band(v_hp, v_hp_max, true);
  end if;
  return new;
end;
$$;

-- Stats exist only for monsters and NPCs (player characters use the sheet).
create or replace function public.encounter_combatant_stats_sync_band()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  update public.encounter_combatants
     set health_band = public.combat_health_band(new.hp, new.hp_max, false)
   where id = new.combatant_id
     and health_band is distinct from public.combat_health_band(new.hp, new.hp_max, false);
  return null;
end;
$$;

-- SECURITY DEFINER, as before: a player changing their own hit points cannot write to
-- encounter_combatants. The body only touches health_band.
create or replace function public.characters_sync_health_band()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.encounter_combatants ec
     set health_band = public.combat_health_band(new.hit_points_current, new.hit_points_max, true)
    from public.encounters e
   where ec.character_id = new.id
     and e.id = ec.encounter_id
     and e.status = 'active'
     and ec.campaign_id = new.campaign_id
     and ec.health_band is distinct from public.combat_health_band(new.hit_points_current, new.hit_points_max, true);
  return null;
end;
$$;

-- 4. Backfill ---------------------------------------------------------------------------
-- encounter_combatants_before_update keeps the old band on a direct update (trigger depth 1),
-- so it is switched off for the rewrite and switched back on right after. A combatant without
-- a source of hit points (monster with no stats row) keeps a null band.

alter table public.encounter_combatants disable trigger encounter_combatants_before_update;

update public.encounter_combatants ec
   set health_band = public.combat_health_band(c.hit_points_current, c.hit_points_max, true)
  from public.characters c, public.encounters e
 where ec.character_id = c.id
   and e.id = ec.encounter_id
   and e.status = 'active'
   and ec.health_band is not null
   and ec.health_band is distinct from public.combat_health_band(c.hit_points_current, c.hit_points_max, true);

update public.encounter_combatants ec
   set health_band = public.combat_health_band(s.hp, s.hp_max, false)
  from public.encounter_combatant_stats s
 where s.combatant_id = ec.id
   and ec.character_id is null
   and ec.health_band is not null
   and ec.health_band is distinct from public.combat_health_band(s.hp, s.hp_max, false);

-- Map any remaining legacy bands (for example combatants of ended encounters).
update public.encounter_combatants
   set health_band = case health_band
         when 'unhurt' then 'healthy'
         when 'wounded' then 'injured'
         when 'badly_wounded' then 'bloodied'
         when 'down' then case when monster_slug is null then 'unconscious' else 'dead' end
       end
 where health_band in ('unhurt', 'wounded', 'badly_wounded', 'down');

alter table public.encounter_combatants enable trigger encounter_combatants_before_update;

-- Sanity checks: the trigger is back on and no legacy band is left.
do $$
begin
  if exists (
    select 1 from pg_trigger
     where tgrelid = 'public.encounter_combatants'::regclass
       and tgname = 'encounter_combatants_before_update'
       and tgenabled <> 'O'
  ) then
    raise exception 'encounter_combatants_before_update is not enabled';
  end if;
  if exists (
    select 1 from public.encounter_combatants
     where health_band in ('unhurt', 'wounded', 'badly_wounded', 'down')
  ) then
    raise exception 'legacy health_band values remain';
  end if;
end
$$;
