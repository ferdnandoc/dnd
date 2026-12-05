-- Combat: recurring spell damage (R5 of docs/superpowers/plans/2026-12-05-revisao-automacao-ataques-magias.md).
-- About 60 spells deal damage at the start or end of a turn, or when a creature enters the area (Acid
-- Arrow, Heat Metal, Cloud of Daggers, Moonbeam, Spirit Guardians, Wall of Fire, Hunger of Hadar...).
--
-- Nothing here runs on its own. The game master saves an effect on a combatant; when that turn comes,
-- the GM client offers a button; the button calls combat_roll_recurring, which rolls the dice on the
-- server and makes a card; the GM confirms full, half or nothing with the existing combat_resolve_attack.
--
-- Reuses the pattern of 20261231130000_targeted_spells.sql:
--   * an absolute end round, cleaned up when the encounter round moves (like condition_expires and
--     encounters_expire_conditions);
--   * the card flow: a recurring effect with a saving throw makes a kind 'save' card (the GM rolls the
--     save with combat_roll_save), one without makes a kind 'recurring' card. Damage is only applied by
--     combat_resolve_attack, on the GM's confirmation.
--
-- Audience: the GM writes (insert, delete, and update of the two counters). Members read the row only
-- when the target combatant is visible to them (the subquery runs with their own RLS, so a hidden
-- monster has no readable effect). The row holds dice, a type, rounds and a DC: no hit points, no AC.
--
-- Changes to existing objects: combat_attacks gets two nullable columns and its kind check is widened
-- to 'recurring'. No policy of any table is loosened.
--
-- ROLLBACK (run as postgres):
--   begin;
--   alter publication supabase_realtime drop table public.combat_recurring_effects;
--   drop trigger encounters_expire_recurring on public.encounters;
--   drop function public.encounters_expire_recurring();
--   drop function public.combat_roll_recurring(uuid);
--   delete from public.combat_attacks where kind = 'recurring' or recurring_effect_id is not null;
--   drop index public.combat_attacks_recurring_once;
--   alter table public.combat_attacks drop constraint combat_attacks_kind_shape;
--   alter table public.combat_attacks drop column recurring_effect_id, drop column recurring_round;
--   alter table public.combat_attacks drop constraint combat_attacks_kind_check;
--   alter table public.combat_attacks add constraint combat_attacks_kind_check check (kind in ('attack', 'save'));
--   alter table public.combat_attacks add constraint combat_attacks_kind_shape check (
--     (kind = 'attack' and attack_total is not null and natural_roll is not null and save_ability is null)
--     or (kind = 'save' and attack_total is null and natural_roll is null and hit is null
--         and save_ability is not null and save_dc is not null));
--   drop table public.combat_recurring_effects;
--   drop function public.combat_recurring_effects_before_insert();
--   commit;

-- 1. The effect --------------------------------------------------------------------------------

create table public.combat_recurring_effects (
  id                  uuid primary key default gen_random_uuid(),
  campaign_id         uuid not null references public.campaigns(id) on delete cascade,
  encounter_id        uuid not null references public.encounters(id) on delete cascade,
  target_combatant_id uuid not null references public.encounter_combatants(id) on delete cascade,
  source_combatant_id uuid references public.encounter_combatants(id) on delete set null,
  label               text not null check (char_length(label) between 1 and 80),
  damage              jsonb not null check (pg_column_size(damage) <= 4000),
  -- 'start' and 'end': the turn of turn_owner. 'enter': never due by itself, the GM rolls it by hand.
  trigger             text not null check (trigger in ('start', 'end', 'enter')),
  turn_owner          text not null default 'target' check (turn_owner in ('target', 'source')),
  -- Absolute round, like condition_expires: the effect is removed when the round passes it.
  ends_round          int not null check (ends_round between 1 and 100000),
  uses_left           int check (uses_left is null or uses_left between 1 and 600),
  save_ability        text check (save_ability is null or save_ability in ('str', 'dex', 'con', 'int', 'wis', 'cha')),
  save_dc             int check (save_dc is null or save_dc between 1 and 40),
  half_on_save        boolean not null default true,
  -- A successful save ends the effect (the GM ends it from the card; nothing is automatic).
  save_ends           boolean not null default false,
  created_at          timestamptz not null default now(),
  check ((save_ability is null) = (save_dc is null)),
  check (not save_ends or save_ability is not null),
  check (turn_owner = 'target' or (trigger <> 'enter' and source_combatant_id is not null))
);

create index combat_recurring_effects_encounter_idx on public.combat_recurring_effects (encounter_id);
create index combat_recurring_effects_target_idx on public.combat_recurring_effects (target_combatant_id);

-- Fills the campaign and the encounter from the target (the client never sends them) and checks the
-- damage list with the same rules as spells. SECURITY INVOKER: the GM insert policy still decides.
create or replace function public.combat_recurring_effects_before_insert()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_source_enc uuid;
  v_status     text;
begin
  select c.campaign_id, c.encounter_id into new.campaign_id, new.encounter_id
    from public.encounter_combatants c where c.id = new.target_combatant_id;
  if new.campaign_id is null then
    raise exception 'combatant not found';
  end if;
  select e.status into v_status from public.encounters e where e.id = new.encounter_id;
  if v_status is distinct from 'active' then
    raise exception 'invalid recurring effect';
  end if;
  if new.source_combatant_id is not null then
    select c.encounter_id into v_source_enc from public.encounter_combatants c where c.id = new.source_combatant_id;
    if v_source_enc is distinct from new.encounter_id then
      raise exception 'invalid recurring effect';
    end if;
  end if;
  if not public.combat_spell_damage_ok(new.damage) or jsonb_array_length(new.damage) < 1 then
    raise exception 'invalid recurring effect';
  end if;
  return new;
end;
$$;

create trigger combat_recurring_effects_before_insert
  before insert on public.combat_recurring_effects
  for each row execute function public.combat_recurring_effects_before_insert();

revoke execute on function public.combat_recurring_effects_before_insert() from public, anon, authenticated;

-- 2. Row level security -------------------------------------------------------------------------

alter table public.combat_recurring_effects enable row level security;

create policy "dm manages recurring effects"
  on public.combat_recurring_effects for all
  to authenticated
  using (public.is_campaign_dm(campaign_id))
  with check (public.is_campaign_dm(campaign_id));

-- The subquery runs with the caller's RLS on encounter_combatants (and so on tokens): the effect on a
-- combatant the player cannot see is not readable either.
create policy "members read visible recurring effects"
  on public.combat_recurring_effects for select
  to authenticated
  using (
    public.is_campaign_member(campaign_id)
    and exists (select 1 from public.encounter_combatants c where c.id = target_combatant_id)
  );

revoke all on table public.combat_recurring_effects from anon, authenticated;
grant select on table public.combat_recurring_effects to authenticated;
grant insert (target_combatant_id, source_combatant_id, label, damage, trigger, turn_owner, ends_round,
              uses_left, save_ability, save_dc, half_on_save, save_ends)
  on table public.combat_recurring_effects to authenticated;
grant update (ends_round, uses_left) on table public.combat_recurring_effects to authenticated;
grant delete on table public.combat_recurring_effects to authenticated;

-- 3. Expiry: when the round moves past the end round, the effect goes (same pattern as conditions) ----

create or replace function public.encounters_expire_recurring()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  delete from public.combat_recurring_effects r
   where r.encounter_id = new.id and r.ends_round < new.round;
  return null;
end;
$$;

create trigger encounters_expire_recurring
  after update of round on public.encounters
  for each row when (new.round is distinct from old.round)
  execute function public.encounters_expire_recurring();

revoke execute on function public.encounters_expire_recurring() from public, anon, authenticated;

-- 4. Cards ----------------------------------------------------------------------------------------

alter table public.combat_attacks
  add column recurring_effect_id uuid references public.combat_recurring_effects(id) on delete set null,
  add column recurring_round int check (recurring_round is null or recurring_round >= 1);

-- One card per effect per round: a reload, a second click or a second GM tab never rolls it twice.
create unique index combat_attacks_recurring_once
  on public.combat_attacks (recurring_effect_id, recurring_round)
  where recurring_effect_id is not null;

alter table public.combat_attacks drop constraint combat_attacks_kind_check;
alter table public.combat_attacks add constraint combat_attacks_kind_check check (kind in ('attack', 'save', 'auto', 'recurring'));
alter table public.combat_attacks drop constraint combat_attacks_kind_shape;
alter table public.combat_attacks add constraint combat_attacks_kind_shape check (
  (kind = 'attack' and attack_total is not null and natural_roll is not null and save_ability is null)
  or (kind = 'save' and attack_total is null and natural_roll is null and hit is null
      and save_ability is not null and save_dc is not null)
  or (kind = 'auto' and attack_total is null and natural_roll is null and hit is true
      and save_ability is null and save_dc is null)
  -- recurring_effect_id is set null when its effect is deleted (a spent one-shot), so it is not required here.
  or (kind = 'recurring' and attack_total is null and natural_roll is null and hit is null
      and save_ability is null));

-- 5. Roll one trigger (GM only, on the GM's button) ----------------------------------------------------
-- SECURITY DEFINER only to insert the card (no client insert grant exists) and to keep the dice in one
-- place; the GM check is explicit. It rolls and makes the card. It applies NO damage: the GM confirms
-- the card with combat_resolve_attack. A second roll in the same round is refused ('already rolled').

create or replace function public.combat_roll_recurring(p_effect_id uuid)
returns public.combat_attacks
language plpgsql
volatile
security definer
set search_path = pg_catalog, public
as $$
declare
  v_user       uuid := auth.uid();
  v_e          public.combat_recurring_effects;
  v_enc        public.encounters;
  v_tgt        public.encounter_combatants;
  v_src        public.encounter_combatants;
  v_tgt_token  public.tokens;
  v_src_token  public.tokens;
  v_map_shown  boolean;
  v_visibility text := 'public';
  v_att_label  text;
  v_tgt_label  text;
  v_part       jsonb;
  v_type       text;
  v_row        public.chat_messages;
  v_ptotal     int;
  v_dmg        jsonb := '[]'::jsonb;
  v_dmg_total  int := 0;
  v_card       public.combat_attacks;
begin
  if v_user is null then
    raise exception 'not signed in';
  end if;
  select * into v_e from public.combat_recurring_effects where id = p_effect_id for update;
  if v_e.id is null or not public.is_campaign_dm(v_e.campaign_id) then
    raise exception 'not the campaign dm';
  end if;
  select * into v_enc from public.encounters where id = v_e.encounter_id;
  if v_enc.status <> 'active' or v_enc.round < 1 or v_e.ends_round < v_enc.round then
    raise exception 'invalid recurring effect';
  end if;
  if exists (select 1 from public.combat_attacks a where a.recurring_effect_id = v_e.id and a.recurring_round = v_enc.round) then
    raise exception 'already rolled this round';
  end if;

  select * into v_tgt from public.encounter_combatants where id = v_e.target_combatant_id;
  if v_tgt.id is null then
    raise exception 'invalid recurring effect';
  end if;
  if v_e.source_combatant_id is not null then
    select * into v_src from public.encounter_combatants where id = v_e.source_combatant_id;
  end if;
  select * into v_tgt_token from public.tokens where id = v_tgt.token_id;
  if v_src.id is not null then
    select * into v_src_token from public.tokens where id = v_src.token_id;
  end if;
  select m.visible_to_players into v_map_shown from public.maps m where m.id = v_enc.map_id;

  -- Same rule as a spell the GM casts: a card about something the table cannot see is GM only.
  if not coalesce(v_map_shown, false)
     or v_tgt_token.id is null or not v_tgt_token.visible_to_players
     or not public.token_cell_revealed(v_tgt_token.map_id, v_tgt_token.grid_col, v_tgt_token.grid_row)
     or (v_src_token.id is not null and not v_src_token.visible_to_players) then
    v_visibility := 'gm';
  end if;

  v_att_label := coalesce(v_src_token.label, v_e.label);
  v_tgt_label := coalesce(v_tgt_token.label, 'Target');

  for v_part in select value from jsonb_array_elements(v_e.damage) loop
    v_type := lower(left(btrim(v_part->>'type'), 30));
    v_row := public.roll_dice(
      v_e.campaign_id, v_part->'terms',
      left(v_tgt_label || ': ' || v_e.label || ' (recurring) damage'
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
    kind, save_ability, save_dc, half_on_save, recurring_effect_id, recurring_round)
  values (
    v_e.campaign_id, v_e.encounter_id, v_src.id, v_tgt.id,
    left(v_att_label, 120), left(v_tgt_label, 120), v_src.character_id, v_tgt.character_id, v_user,
    v_visibility, left(v_e.label, 80), 'ranged', 'normal', 'normal', '{}',
    null, null, null, false, v_dmg, v_dmg_total,
    case when v_e.save_ability is null then 'recurring' else 'save' end,
    v_e.save_ability, v_e.save_dc, v_e.half_on_save, v_e.id, v_enc.round)
  returning * into v_card;

  -- A limited effect (Acid Arrow: once) is spent by the roll, whatever the GM then confirms.
  if v_e.uses_left is not null then
    if v_e.uses_left <= 1 then
      delete from public.combat_recurring_effects where id = v_e.id;
    else
      update public.combat_recurring_effects set uses_left = v_e.uses_left - 1 where id = v_e.id;
    end if;
  end if;

  return v_card;
end;
$$;

revoke all on function public.combat_roll_recurring(uuid) from public, anon;
grant execute on function public.combat_roll_recurring(uuid) to authenticated;

-- 6. Realtime: players see their own effects (the row has nothing secret) ---------------------------------

alter publication supabase_realtime add table public.combat_recurring_effects;
