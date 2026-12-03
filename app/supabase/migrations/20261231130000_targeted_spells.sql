-- Combat: a spell cast at a target (Phase 1, item 1.4). Minimal version of
-- docs/superpowers/specs/2026-12-03-combate-magia-alvo-design.md: one caster, one target, one card.
--
-- Reuses the targeted attack machinery (combat_attacks cards, combat_attack_resolutions, the
-- existing combat_resolve_attack and combat_apply_damage) and adds:
--   * kind 'attack' (spell attack roll against the AC, damage on a hit: delegates to
--     combat_declare_attack) or 'save' (the target saves against the caster's DC, damage rolled once).
--   * combat_roll_save: the GM rolls the target's saving throw from a button on the card. The d20 and
--     success are public on the card; the total (which would leak the monster bonus) is DM only.
--   * combat_apply_spell_condition: the GM applies the condition of the spell, with a duration in
--     rounds. Conditions expire when the encounter round reaches the end round (trigger below).
--
-- Open decisions of the design, adopted as recommended there:
--   1. natural_roll and attack_total become nullable, required only when kind = 'attack' (check).
--   2. encounter_combatant_stats.save_bonuses jsonb (six abilities), filled from the compendium when
--      a monster joins the fight (and backfilled below). DM only, like the armor class.
--   3. encounter_combatants.condition_expires jsonb maps a condition to the round it ends.
--   4. Concentration of a monster is not tracked or rolled here.
--   5. Healing and utility spells are not in this migration.
--
-- Additive, except that the stats insert trigger function is replaced (same body plus the save
-- bonuses) and attack_total and natural_roll become nullable (guarded by a check).
--
-- ROLLBACK (run as postgres):
--   begin;
--   drop trigger encounters_expire_conditions on public.encounters;
--   drop function public.encounters_expire_conditions();
--   drop trigger encounter_combatants_prune_expiry on public.encounter_combatants;
--   drop function public.encounter_combatants_prune_expiry();
--   drop function public.combat_apply_spell_condition(uuid);
--   drop function public.combat_roll_save(uuid, int, text);
--   drop function public.combat_declare_spell(uuid, uuid, text, text, text, int, text, text, text[], text, int, boolean, jsonb, int, text, int, boolean, int);
--   drop function public.combat_spell_damage_ok(jsonb);
--   drop table public.combat_attack_save_rolls;
--   delete from public.combat_attacks where kind = 'save';
--   alter table public.combat_attacks drop constraint combat_attacks_kind_shape;
--   alter table public.combat_attacks drop constraint combat_attacks_condition_shape;
--   alter table public.combat_attacks drop column kind, drop column slot_level, drop column save_ability,
--     drop column save_dc, drop column half_on_save, drop column save_natural, drop column save_success,
--     drop column condition, drop column condition_rounds, drop column condition_applied_at;
--   alter table public.combat_attacks alter column attack_total set not null, alter column natural_roll set not null;
--   alter table public.encounter_combatants drop column condition_expires;
--   alter table public.encounter_combatant_stats drop column save_bonuses;
--   -- restore encounter_combatant_stats_before_insert() from 20261201120000_combat_encounters.sql
--   drop function public.combat_monster_save_bonuses(text);
--   commit;

-- 1. Monster save bonuses (DM only table) ---------------------------------------------------

create or replace function public.combat_monster_save_bonuses(p_slug text)
returns jsonb
language sql
stable
security invoker
set search_path = pg_catalog, public
as $$
  select jsonb_object_agg(
    a.k,
    case
      when jsonb_typeof(m.saving_throws -> a.k) = 'number' and (m.saving_throws ->> a.k) ~ '^-?[0-9]{1,3}$'
        then (m.saving_throws ->> a.k)::int
      else floor((coalesce(a.score, 10) - 10) / 2.0)::int
    end)
  from public.compendium_monsters m
  cross join lateral (values
    ('str', m.str_score), ('dex', m.dex_score), ('con', m.con_score),
    ('int', m.int_score), ('wis', m.wis_score), ('cha', m.cha_score)) as a(k, score)
  where m.slug = p_slug
$$;

revoke all on function public.combat_monster_save_bonuses(text) from public, anon;
grant execute on function public.combat_monster_save_bonuses(text) to authenticated;

alter table public.encounter_combatant_stats
  add column save_bonuses jsonb check (save_bonuses is null or pg_column_size(save_bonuses) <= 400);

create or replace function public.encounter_combatant_stats_before_insert()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_character uuid;
  v_slug text;
begin
  select c.campaign_id, c.map_id, c.character_id, c.monster_slug
    into new.campaign_id, new.map_id, v_character, v_slug
    from public.encounter_combatants c where c.id = new.combatant_id;
  if new.campaign_id is null then
    raise exception 'combatant not found';
  end if;
  if v_character is not null then
    raise exception 'player characters use the character sheet for hit points';
  end if;
  if new.save_bonuses is null and v_slug is not null then
    new.save_bonuses := public.combat_monster_save_bonuses(v_slug);
  end if;
  return new;
end;
$$;

update public.encounter_combatant_stats s
   set save_bonuses = public.combat_monster_save_bonuses(c.monster_slug)
  from public.encounter_combatants c
 where c.id = s.combatant_id and c.monster_slug is not null and s.save_bonuses is null;

-- 2. Condition durations --------------------------------------------------------------------

alter table public.encounter_combatants
  add column condition_expires jsonb not null default '{}'::jsonb
    check (jsonb_typeof(condition_expires) = 'object' and pg_column_size(condition_expires) <= 600);

-- A condition that was removed by hand drops its end round, so a later manual one is not cut short.
create or replace function public.encounter_combatants_prune_expiry()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if new.condition_expires <> '{}'::jsonb then
    new.condition_expires := coalesce(
      (select jsonb_object_agg(e.key, e.value)
         from jsonb_each(new.condition_expires) e
        where e.key = any (new.conditions)),
      '{}'::jsonb);
  end if;
  return new;
end;
$$;

create trigger encounter_combatants_prune_expiry
  before update on public.encounter_combatants
  for each row execute function public.encounter_combatants_prune_expiry();

-- When the round advances, conditions whose end round has come are removed.
create or replace function public.encounters_expire_conditions()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  update public.encounter_combatants c
     set conditions = array(
           select x from unnest(c.conditions) x
            where case when jsonb_typeof(c.condition_expires -> x) = 'number'
                       then (c.condition_expires ->> x)::numeric > new.round
                       else true end),
         condition_expires = coalesce(
           (select jsonb_object_agg(e.key, e.value)
              from jsonb_each(c.condition_expires) e
             where case when jsonb_typeof(e.value) = 'number'
                        then (e.value #>> '{}')::numeric > new.round
                        else false end),
           '{}'::jsonb)
   where c.encounter_id = new.id and c.condition_expires <> '{}'::jsonb;
  return null;
end;
$$;

create trigger encounters_expire_conditions
  after update of round on public.encounters
  for each row when (new.round is distinct from old.round)
  execute function public.encounters_expire_conditions();

revoke execute on function public.encounter_combatants_prune_expiry() from public, anon, authenticated;
revoke execute on function public.encounters_expire_conditions() from public, anon, authenticated;

-- 3. Card columns ---------------------------------------------------------------------------

alter table public.combat_attacks
  add column kind text not null default 'attack' check (kind in ('attack', 'save')),
  add column slot_level int check (slot_level is null or slot_level between 0 and 9),
  add column save_ability text check (save_ability is null or save_ability in ('str', 'dex', 'con', 'int', 'wis', 'cha')),
  add column save_dc int check (save_dc is null or save_dc between 1 and 40),
  add column half_on_save boolean not null default true,
  add column save_natural int check (save_natural is null or save_natural between 1 and 20),
  add column save_success boolean,  -- null until the GM rolls the target's save
  add column condition text check (condition is null or condition in (
    'blinded', 'charmed', 'deafened', 'frightened', 'grappled', 'incapacitated', 'invisible',
    'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious')),
  add column condition_rounds int check (condition_rounds is null or condition_rounds between 1 and 600),
  add column condition_applied_at timestamptz,
  alter column attack_total drop not null,
  alter column natural_roll drop not null,
  add constraint combat_attacks_kind_shape check (
    (kind = 'attack' and attack_total is not null and natural_roll is not null and save_ability is null)
    or (kind = 'save' and attack_total is null and natural_roll is null and hit is null
        and save_ability is not null and save_dc is not null)),
  add constraint combat_attacks_condition_shape check (
    (condition is null) = (condition_rounds is null)
    and (condition_applied_at is null or condition is not null));

-- DM only: the total of the target's saving throw includes the monster bonus, so it never goes on the card.
create table public.combat_attack_save_rolls (
  attack_id   uuid primary key,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  bonus       int not null,
  total       int,   -- null when the save failed automatically
  auto_fail   boolean not null default false,
  mode        text not null check (mode in ('normal', 'advantage', 'disadvantage')),
  created_at  timestamptz not null default now(),
  foreign key (attack_id, campaign_id) references public.combat_attacks(id, campaign_id) on delete cascade
);

alter table public.combat_attack_save_rolls enable row level security;

create policy "dm reads save rolls"
  on public.combat_attack_save_rolls for select
  to authenticated
  using (public.is_campaign_dm(campaign_id));

revoke all on table public.combat_attack_save_rolls from anon, authenticated;
grant select on table public.combat_attack_save_rolls to authenticated;

-- 4. Validate a damage list (same rules as combat_declare_attack, without the critical doubling) ----

create or replace function public.combat_spell_damage_ok(p_damage jsonb)
returns boolean
language plpgsql
immutable
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_part  jsonb;
  v_pterm jsonb;
begin
  if p_damage is null or jsonb_typeof(p_damage) <> 'array' or jsonb_array_length(p_damage) > 6 then
    return false;
  end if;
  for v_part in select value from jsonb_array_elements(p_damage) loop
    if jsonb_typeof(v_part) <> 'object'
       or jsonb_typeof(v_part->'type') is distinct from 'string'
       or jsonb_typeof(v_part->'terms') is distinct from 'array'
       or jsonb_array_length(v_part->'terms') < 1 or jsonb_array_length(v_part->'terms') > 20 then
      return false;
    end if;
    for v_pterm in select value from jsonb_array_elements(v_part->'terms') loop
      if jsonb_typeof(v_pterm) <> 'object'
         or jsonb_typeof(v_pterm->'type') is distinct from 'string'
         or v_pterm->>'type' not in ('dice', 'const')
         or jsonb_typeof(v_pterm->'sign') is distinct from 'number'
         or (v_pterm->>'sign') not in ('1', '-1') then
        return false;
      end if;
      if v_pterm->>'type' = 'const' then
        if jsonb_typeof(v_pterm->'value') is distinct from 'number'
           or (v_pterm->>'value') !~ '^[0-9]{1,5}$'
           or (v_pterm->>'value')::int > 10000 then
          return false;
        end if;
      else
        if jsonb_typeof(v_pterm->'count') is distinct from 'number' or (v_pterm->>'count') !~ '^[0-9]{1,3}$'
           or jsonb_typeof(v_pterm->'sides') is distinct from 'number' or (v_pterm->>'sides') !~ '^[0-9]{1,4}$'
           or (v_pterm->>'count')::int < 1 or (v_pterm->>'count')::int > 50
           or (v_pterm->>'sides')::int < 2 or (v_pterm->>'sides')::int > 1000 then
          return false;
        end if;
        if v_pterm->'keep' is not null and jsonb_typeof(v_pterm->'keep') <> 'null' then
          if jsonb_typeof(v_pterm->'keep') <> 'object'
             or jsonb_typeof(v_pterm->'keep'->'mode') is distinct from 'string'
             or (v_pterm->'keep'->>'mode') not in ('h', 'l')
             or jsonb_typeof(v_pterm->'keep'->'n') is distinct from 'number'
             or (v_pterm->'keep'->>'n') !~ '^[0-9]{1,3}$'
             or (v_pterm->'keep'->>'n')::int < 1
             or (v_pterm->'keep'->>'n')::int > (v_pterm->>'count')::int then
            return false;
          end if;
        end if;
      end if;
    end loop;
  end loop;
  return true;
end;
$$;

revoke all on function public.combat_spell_damage_ok(jsonb) from public, anon;
grant execute on function public.combat_spell_damage_ok(jsonb) to authenticated;

-- 5. Declare a spell at a target ------------------------------------------------------------
-- SECURITY DEFINER for the same reason as combat_declare_attack (the player must learn the result
-- against numbers they cannot read). One generic error 'invalid spell' for every refusal.
-- kind 'attack': validated and rolled by combat_declare_attack (AC read there, never stored).
-- kind 'save': the damage is rolled once, now, in full; the save is rolled later by the GM.

create or replace function public.combat_declare_spell(
  p_caster           uuid,
  p_target           uuid,
  p_label            text,
  p_kind             text,
  p_range            text default 'ranged',
  p_to_hit           int default 0,
  p_mode             text default 'normal',
  p_auto_mode        text default 'normal',
  p_reasons          text[] default '{}',
  p_save_ability     text default null,
  p_save_dc          int default null,
  p_half_on_save     boolean default true,
  p_damage           jsonb default '[]'::jsonb,
  p_slot_level       int default null,
  p_condition        text default null,
  p_condition_rounds int default null,
  p_secret           boolean default false,
  p_target_ac        int default null
)
returns public.combat_attacks
language plpgsql
volatile
security definer
set search_path = pg_catalog, public
as $$
declare
  v_user       uuid := auth.uid();
  v_att        public.encounter_combatants;
  v_tgt        public.encounter_combatants;
  v_enc        public.encounters;
  v_dm         boolean;
  v_att_token  public.tokens;
  v_tgt_token  public.tokens;
  v_map_shown  boolean;
  v_att_label  text;
  v_tgt_label  text;
  v_visibility text;
  v_label      text;
  v_row        public.chat_messages;
  v_part       jsonb;
  v_type       text;
  v_dmg        jsonb := '[]'::jsonb;
  v_dmg_total  int := 0;
  v_ptotal     int;
  v_card       public.combat_attacks;
begin
  if v_user is null then
    raise exception 'not signed in';
  end if;
  v_label := left(btrim(coalesce(p_label, '')), 80);
  if p_caster is null or p_target is null or p_caster = p_target
     or v_label = '' or p_kind is null or p_kind not in ('attack', 'save')
     or (p_slot_level is not null and (p_slot_level < 0 or p_slot_level > 9))
     or ((p_condition is null) <> (p_condition_rounds is null))
     or (p_condition is not null and (
           p_condition not in ('blinded', 'charmed', 'deafened', 'frightened', 'grappled', 'incapacitated',
                               'invisible', 'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained',
                               'stunned', 'unconscious')
           or p_condition_rounds < 1 or p_condition_rounds > 600)) then
    raise exception 'invalid spell';
  end if;

  if p_kind = 'attack' then
    -- combat_declare_attack checks everything about the attack (any refusal becomes 'invalid spell').
    begin
      v_card := public.combat_declare_attack(
        p_caster, p_target, v_label, coalesce(p_range, 'ranged'), p_to_hit, p_mode, p_auto_mode,
        coalesce(p_reasons, '{}'), p_damage, p_secret, p_target_ac);
    exception when others then
      raise exception 'invalid spell';
    end;
    update public.combat_attacks
       set slot_level = p_slot_level, half_on_save = false,
           condition = p_condition, condition_rounds = p_condition_rounds
     where id = v_card.id
    returning * into v_card;
    return v_card;
  end if;

  -- kind 'save'
  if p_save_ability is null or p_save_ability not in ('str', 'dex', 'con', 'int', 'wis', 'cha')
     or p_save_dc is null or p_save_dc < 1 or p_save_dc > 40
     or p_half_on_save is null
     or not public.combat_spell_damage_ok(p_damage) then
    raise exception 'invalid spell';
  end if;

  select * into v_att from public.encounter_combatants where id = p_caster;
  select * into v_tgt from public.encounter_combatants where id = p_target;
  if v_att.id is null or v_tgt.id is null or v_att.encounter_id <> v_tgt.encounter_id then
    raise exception 'invalid spell';
  end if;
  select * into v_enc from public.encounters where id = v_att.encounter_id;
  if v_enc.status <> 'active' or not public.is_campaign_member(v_enc.campaign_id) then
    raise exception 'invalid spell';
  end if;

  v_dm := public.is_campaign_dm(v_enc.campaign_id);
  select * into v_att_token from public.tokens where id = v_att.token_id;
  select * into v_tgt_token from public.tokens where id = v_tgt.token_id;
  select m.visible_to_players into v_map_shown from public.maps m where m.id = v_enc.map_id;
  v_att_label := coalesce(v_att_token.label, 'Caster');
  v_tgt_label := coalesce(v_tgt_token.label, 'Target');

  if v_dm then
    v_visibility := 'public';
    if coalesce(p_secret, false)
       or not coalesce(v_map_shown, false)
       or v_att_token.id is null or v_tgt_token.id is null
       or not v_att_token.visible_to_players or not v_tgt_token.visible_to_players
       or not public.token_cell_revealed(v_att_token.map_id, v_att_token.grid_col, v_att_token.grid_row)
       or not public.token_cell_revealed(v_tgt_token.map_id, v_tgt_token.grid_col, v_tgt_token.grid_row) then
      v_visibility := 'gm';
    end if;
  else
    if p_save_dc > 30 then
      raise exception 'invalid spell';
    end if;
    if v_tgt_token.id is null
       or not coalesce(v_map_shown, false)
       or not v_tgt_token.visible_to_players
       or not public.token_cell_revealed(v_tgt_token.map_id, v_tgt_token.grid_col, v_tgt_token.grid_row) then
      raise exception 'invalid spell';
    end if;
    if v_att.character_id is null
       or not exists (select 1 from public.characters c where c.id = v_att.character_id and c.owner_user_id = v_user) then
      raise exception 'invalid spell';
    end if;
    if v_tgt.character_id is not null then
      raise exception 'invalid spell';
    end if;
    v_visibility := 'public';
  end if;

  for v_part in select value from jsonb_array_elements(p_damage) loop
    v_type := lower(left(btrim(v_part->>'type'), 30));
    v_row := public.roll_dice(
      v_enc.campaign_id, v_part->'terms',
      left(v_att_label || ' -> ' || v_tgt_label || ': ' || v_label || ' damage'
           || case when v_type <> '' then ' (' || v_type || ')' else '' end, 200),
      v_visibility);
    v_ptotal := greatest((v_row.roll->>'total')::int, 0);
    v_dmg_total := least(v_dmg_total + v_ptotal, 100000);
    v_dmg := v_dmg || jsonb_build_array(jsonb_build_object(
      'type', v_type, 'total', v_ptotal, 'expression', v_row.roll->>'expression', 'message_id', v_row.id));
  end loop;

  insert into public.combat_attacks (
    campaign_id, encounter_id, attacker_combatant_id, target_combatant_id,
    attacker_label, target_label, attacker_character_id, target_character_id, attacker_user_id,
    visibility, label, range_kind, mode, auto_mode, reasons,
    attack_total, natural_roll, hit, crit, damage, damage_total,
    kind, slot_level, save_ability, save_dc, half_on_save, condition, condition_rounds)
  values (
    v_enc.campaign_id, v_enc.id, v_att.id, v_tgt.id,
    left(v_att_label, 120), left(v_tgt_label, 120), v_att.character_id, v_tgt.character_id, v_user,
    v_visibility, v_label, 'ranged', 'normal', 'normal', '{}',
    null, null, null, false, v_dmg, v_dmg_total,
    'save', p_slot_level, p_save_ability, p_save_dc, p_half_on_save, p_condition, p_condition_rounds)
  returning * into v_card;

  return v_card;
end;
$$;

-- 6. The GM rolls the target's saving throw ---------------------------------------------------
-- SECURITY DEFINER only to write the save columns of the card (the DM has no column grant on them)
-- and to read the monster bonus; the DM check is explicit. Returns what the DM may see.
-- Paralyzed and Stunned targets fail Strength and Dexterity saves automatically (no roll).
-- Exhaustion reduces the d20 test by 2 per level. The roll message is GM only: it holds the total.

create or replace function public.combat_roll_save(
  p_attack_id uuid,
  p_bonus     int default null,
  p_mode      text default 'normal'
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public
as $$
declare
  v_card    public.combat_attacks;
  v_tgt     public.encounter_combatants;
  v_bonus   int;
  v_stats   jsonb;
  v_terms   jsonb;
  v_row     public.chat_messages;
  v_total   int;
  v_natural int;
  v_auto    boolean := false;
  v_success boolean;
begin
  select * into v_card from public.combat_attacks where id = p_attack_id for update;
  if v_card.id is null or not public.is_campaign_dm(v_card.campaign_id) then
    raise exception 'not the campaign dm';
  end if;
  if v_card.kind <> 'save' or v_card.save_success is not null or v_card.resolved_at is not null
     or v_card.target_combatant_id is null
     or p_mode is null or p_mode not in ('normal', 'advantage', 'disadvantage')
     or (p_bonus is not null and (p_bonus < -10 or p_bonus > 30)) then
    raise exception 'invalid save';
  end if;
  select * into v_tgt from public.encounter_combatants where id = v_card.target_combatant_id;
  if v_tgt.id is null then
    raise exception 'target is no longer in combat';
  end if;

  if v_tgt.character_id is null then
    select s.save_bonuses into v_stats from public.encounter_combatant_stats s where s.combatant_id = v_tgt.id;
    v_bonus := coalesce((v_stats ->> v_card.save_ability)::int, p_bonus, 0);
  else
    v_bonus := coalesce(p_bonus, 0);
  end if;
  v_bonus := v_bonus - 2 * v_tgt.exhaustion;

  if v_card.save_ability in ('str', 'dex') and v_tgt.conditions && array['paralyzed', 'stunned'] then
    v_auto := true;
    v_success := false;
  else
    v_terms := jsonb_build_array(
      case when p_mode = 'normal'
        then jsonb_build_object('type', 'dice', 'sign', 1, 'count', 1, 'sides', 20, 'keep', null)
        else jsonb_build_object('type', 'dice', 'sign', 1, 'count', 2, 'sides', 20,
               'keep', jsonb_build_object('mode', case when p_mode = 'advantage' then 'h' else 'l' end, 'n', 1))
      end);
    if v_bonus <> 0 then
      v_terms := v_terms || jsonb_build_array(
        jsonb_build_object('type', 'const', 'sign', case when v_bonus < 0 then -1 else 1 end, 'value', abs(v_bonus)));
    end if;
    v_row := public.roll_dice(
      v_card.campaign_id, v_terms,
      left(v_card.target_label || ': ' || upper(v_card.save_ability) || ' save vs ' || v_card.label, 200),
      'gm');
    v_total := (v_row.roll->>'total')::int;
    v_natural := (v_row.roll->'terms'->0->>'subtotal')::int;
    -- A saving throw has no automatic success or failure on a 1 or 20: the total decides.
    v_success := v_total >= v_card.save_dc;
  end if;

  insert into public.combat_attack_save_rolls (attack_id, campaign_id, bonus, total, auto_fail, mode)
  values (v_card.id, v_card.campaign_id, v_bonus, v_total, v_auto, p_mode);

  update public.combat_attacks
     set save_natural = v_natural, save_success = v_success
   where id = v_card.id;

  return jsonb_build_object('success', v_success, 'natural', v_natural, 'total', v_total, 'bonus', v_bonus, 'auto_fail', v_auto);
end;
$$;

-- 7. Apply the condition of the spell (GM only) -----------------------------------------------

create or replace function public.combat_apply_spell_condition(p_attack_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = pg_catalog, public
as $$
declare
  v_card  public.combat_attacks;
  v_round int;
begin
  select * into v_card from public.combat_attacks where id = p_attack_id for update;
  if v_card.id is null or not public.is_campaign_dm(v_card.campaign_id) then
    raise exception 'not the campaign dm';
  end if;
  if v_card.condition is null or v_card.condition_applied_at is not null or v_card.target_combatant_id is null then
    raise exception 'invalid condition';
  end if;
  select e.round into v_round from public.encounters e where e.id = v_card.encounter_id;
  update public.encounter_combatants c
     set conditions = case when v_card.condition = any (c.conditions) then c.conditions
                           else array_append(c.conditions, v_card.condition) end,
         condition_expires = c.condition_expires
           || jsonb_build_object(v_card.condition, coalesce(v_round, 0) + v_card.condition_rounds)
   where c.id = v_card.target_combatant_id;
  if not found then
    raise exception 'target is no longer in combat';
  end if;
  update public.combat_attacks set condition_applied_at = now() where id = v_card.id;
end;
$$;

revoke all on function public.combat_declare_spell(uuid, uuid, text, text, text, int, text, text, text[], text, int, boolean, jsonb, int, text, int, boolean, int) from public, anon;
revoke all on function public.combat_roll_save(uuid, int, text) from public, anon;
revoke all on function public.combat_apply_spell_condition(uuid) from public, anon;
grant execute on function public.combat_declare_spell(uuid, uuid, text, text, text, int, text, text, text[], text, int, boolean, jsonb, int, text, int, boolean, int) to authenticated;
grant execute on function public.combat_roll_save(uuid, int, text) to authenticated;
grant execute on function public.combat_apply_spell_condition(uuid) to authenticated;
