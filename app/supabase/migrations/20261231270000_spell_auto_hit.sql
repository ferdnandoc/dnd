-- Combat: a spell card that hits on its own (kind 'auto'), for darts such as Magic Missile.
-- Part of flow R2 of docs/superpowers/plans/2026-12-05-revisao-automacao-ataques-magias.md.
--
-- combat_declare_spell (same signature as before) now also accepts p_kind = 'auto': no attack roll, no
-- saving throw. The damage is rolled once, now, by the server; the card is stored with hit = true,
-- attack_total and natural_roll null. The GM confirms full, half or nothing exactly as for any card.
-- Visibility rules are unchanged (same code path as kind 'save'): a player may only target a visible
-- monster on a shown map, from a token of their own character. Nothing is loosened in RLS.
-- Schema: the kind check and the kind shape check accept the new kind. Additive, existing rows stay valid.
-- NOT applied to production.
--
-- ROLLBACK (run as postgres): delete the auto cards, restore the two checks, then re-run the
-- create function of 20261231130000_targeted_spells.sql section 5 (the body there is the previous one).
--   begin;
--   delete from public.combat_attacks where kind = 'auto';
--   alter table public.combat_attacks drop constraint combat_attacks_kind_shape;
--   alter table public.combat_attacks drop constraint combat_attacks_kind_check;
--   alter table public.combat_attacks add constraint combat_attacks_kind_check check (kind in ('attack', 'save'));
--   alter table public.combat_attacks add constraint combat_attacks_kind_shape check (
--     (kind = 'attack' and attack_total is not null and natural_roll is not null and save_ability is null)
--     or (kind = 'save' and attack_total is null and natural_roll is null and hit is null
--         and save_ability is not null and save_dc is not null));
--   -- then recreate public.combat_declare_spell from 20261231130000_targeted_spells.sql
--   commit;

alter table public.combat_attacks drop constraint combat_attacks_kind_check;
alter table public.combat_attacks
  add constraint combat_attacks_kind_check check (kind in ('attack', 'save', 'auto'));

alter table public.combat_attacks drop constraint combat_attacks_kind_shape;
alter table public.combat_attacks
  add constraint combat_attacks_kind_shape check (
    (kind = 'attack' and attack_total is not null and natural_roll is not null and save_ability is null)
    or (kind = 'save' and attack_total is null and natural_roll is null and hit is null
        and save_ability is not null and save_dc is not null)
    or (kind = 'auto' and attack_total is null and natural_roll is null and hit is true
        and save_ability is null and save_dc is null));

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
     or v_label = '' or p_kind is null or p_kind not in ('attack', 'save', 'auto')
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

  -- kind 'save' (the target saves against the DC) or kind 'auto' (hits on its own, no roll, no save:
  -- Magic Missile darts). Both roll their damage once, now, in full.
  if p_kind = 'save' and (
       p_save_ability is null or p_save_ability not in ('str', 'dex', 'con', 'int', 'wis', 'cha')
       or p_save_dc is null or p_save_dc < 1 or p_save_dc > 40
       or p_half_on_save is null) then
    raise exception 'invalid spell';
  end if;
  if p_kind = 'auto' and (
       p_save_ability is not null or p_save_dc is not null
       or p_damage is null or jsonb_typeof(p_damage) <> 'array' or jsonb_array_length(p_damage) < 1) then
    raise exception 'invalid spell';
  end if;
  if not public.combat_spell_damage_ok(p_damage) then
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
    if p_kind = 'save' and p_save_dc > 30 then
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
    null, null, case when p_kind = 'auto' then true else null end, false, v_dmg, v_dmg_total,
    p_kind, p_slot_level, case when p_kind = 'save' then p_save_ability end, case when p_kind = 'save' then p_save_dc end,
    case when p_kind = 'save' then p_half_on_save else false end, p_condition, p_condition_rounds)
  returning * into v_card;

  return v_card;
end;
$$;

-- Same grants as before: create or replace keeps them, restated for clarity.
revoke all on function public.combat_declare_spell(uuid, uuid, text, text, text, int, text, text, text[], text, int, boolean, jsonb, int, text, int, boolean, int) from public, anon;
grant execute on function public.combat_declare_spell(uuid, uuid, text, text, text, int, text, text, text[], text, int, boolean, jsonb, int, text, int, boolean, int) to authenticated;
