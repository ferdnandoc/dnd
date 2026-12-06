-- Combat: one cast, one damage roll, many targets (flow B of docs/superpowers/plans/2026-12-05-fase2-ondas-paralelas.md).
--
-- combat_declare_spell rolls damage per target. The rule asks for ONE damage roll per casting, applied to
-- every target, each with its own saving throw (half damage when it passes). combat_declare_cast takes the
-- list of targets, rolls the damage once with roll_dice, and makes one card per target carrying that same
-- damage (same totals, same message ids). The save of each target is still rolled later by the GM with
-- combat_roll_save, so each card keeps its own save. The GM still confirms each card with
-- combat_resolve_attack, and the concentration check after the damage is unchanged (client side).
--
-- Kinds: 'save' and 'auto' (no attack roll here: an attack roll is per target, use combat_declare_spell).
-- Authority and visibility are the same as combat_declare_spell, checked for EVERY target before anything
-- is rolled, and any failure refuses the whole cast with 'invalid spell':
--   - a player: only from a token of their own character, only at monsters that are visible on a shown map
--     and in a revealed cell, never at a character;
--   - the GM: public cards, but a card of a hidden target, a secret cast or a hidden caster is GM only.
--     The single dice message is public only when every card is public, else GM only. Its text names the
--     caster and the spell, never a target, so a hidden target is not leaked by it.
-- The caster cannot target themselves; repeated targets count once; at most 24 targets.
-- Additive: one new function, no table or check changes. NOT applied to production.
--
-- ROLLBACK (run as postgres):
--   drop function public.combat_declare_cast(uuid, uuid[], text, text, text, int, boolean, jsonb, int, text, int, boolean);

create or replace function public.combat_declare_cast(
  p_caster           uuid,
  p_targets          uuid[],
  p_label            text,
  p_kind             text,
  p_save_ability     text default null,
  p_save_dc          int default null,
  p_half_on_save     boolean default true,
  p_damage           jsonb default '[]'::jsonb,
  p_slot_level       int default null,
  p_condition        text default null,
  p_condition_rounds int default null,
  p_secret           boolean default false
)
returns setof public.combat_attacks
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
  v_label      text;
  v_ids        uuid[];
  v_id         uuid;
  v_vis        text;
  v_roll_vis   text := 'public';
  v_row        public.chat_messages;
  v_part       jsonb;
  v_type       text;
  v_dmg        jsonb := '[]'::jsonb;
  v_dmg_total  int := 0;
  v_ptotal     int;
  v_card       public.combat_attacks;
  v_vis_by_id  jsonb := '{}'::jsonb;
begin
  if v_user is null then
    raise exception 'not signed in';
  end if;
  v_label := left(btrim(coalesce(p_label, '')), 80);
  if p_targets is null then
    raise exception 'invalid spell';
  end if;
  -- Distinct targets, in the order given.
  select coalesce(array_agg(t.id order by t.ord), '{}') into v_ids
    from (select u.id, min(u.ord) as ord from unnest(p_targets) with ordinality as u(id, ord) group by u.id) t;
  if p_caster is null or v_label = '' or array_length(v_ids, 1) is null or array_length(v_ids, 1) > 24
     or p_caster = any (v_ids) or null = any (v_ids)
     or p_kind is null or p_kind not in ('save', 'auto')
     or (p_slot_level is not null and (p_slot_level < 0 or p_slot_level > 9))
     or ((p_condition is null) <> (p_condition_rounds is null))
     or (p_condition is not null and (
           p_condition not in ('blinded', 'charmed', 'deafened', 'frightened', 'grappled', 'incapacitated',
                               'invisible', 'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained',
                               'stunned', 'unconscious')
           or p_condition_rounds < 1 or p_condition_rounds > 600)) then
    raise exception 'invalid spell';
  end if;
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
  if v_att.id is null then
    raise exception 'invalid spell';
  end if;
  select * into v_enc from public.encounters where id = v_att.encounter_id;
  if v_enc.status <> 'active' or not public.is_campaign_member(v_enc.campaign_id) then
    raise exception 'invalid spell';
  end if;
  v_dm := public.is_campaign_dm(v_enc.campaign_id);
  select * into v_att_token from public.tokens where id = v_att.token_id;
  select m.visible_to_players into v_map_shown from public.maps m where m.id = v_enc.map_id;
  v_att_label := coalesce(v_att_token.label, 'Caster');

  if not v_dm then
    if p_kind = 'save' and p_save_dc > 30 then
      raise exception 'invalid spell';
    end if;
    if v_att.character_id is null
       or not exists (select 1 from public.characters c where c.id = v_att.character_id and c.owner_user_id = v_user) then
      raise exception 'invalid spell';
    end if;
  end if;

  -- Validate every target and decide the visibility of its card BEFORE rolling anything.
  foreach v_id in array v_ids loop
    select * into v_tgt from public.encounter_combatants where id = v_id;
    if v_tgt.id is null or v_tgt.encounter_id <> v_att.encounter_id then
      raise exception 'invalid spell';
    end if;
    select * into v_tgt_token from public.tokens where id = v_tgt.token_id;
    if v_dm then
      v_vis := 'public';
      if coalesce(p_secret, false)
         or not coalesce(v_map_shown, false)
         or v_att_token.id is null or v_tgt_token.id is null
         or not v_att_token.visible_to_players or not v_tgt_token.visible_to_players
         or not public.token_cell_revealed(v_att_token.map_id, v_att_token.grid_col, v_att_token.grid_row)
         or not public.token_cell_revealed(v_tgt_token.map_id, v_tgt_token.grid_col, v_tgt_token.grid_row) then
        v_vis := 'gm';
      end if;
    else
      if v_tgt_token.id is null
         or not coalesce(v_map_shown, false)
         or not v_tgt_token.visible_to_players
         or not public.token_cell_revealed(v_tgt_token.map_id, v_tgt_token.grid_col, v_tgt_token.grid_row) then
        raise exception 'invalid spell';
      end if;
      if v_tgt.character_id is not null then
        raise exception 'invalid spell';
      end if;
      v_vis := 'public';
    end if;
    if v_vis = 'gm' then
      v_roll_vis := 'gm';
    end if;
    v_vis_by_id := v_vis_by_id || jsonb_build_object(v_id::text, v_vis);
  end loop;

  -- ONE roll for the whole cast. The text never names a target.
  for v_part in select value from jsonb_array_elements(p_damage) loop
    v_type := lower(left(btrim(v_part->>'type'), 30));
    v_row := public.roll_dice(
      v_enc.campaign_id, v_part->'terms',
      left(v_att_label || ': ' || v_label || ' damage'
           || case when v_type <> '' then ' (' || v_type || ')' else '' end, 200),
      v_roll_vis);
    v_ptotal := greatest((v_row.roll->>'total')::int, 0);
    v_dmg_total := least(v_dmg_total + v_ptotal, 100000);
    v_dmg := v_dmg || jsonb_build_array(jsonb_build_object(
      'type', v_type, 'total', v_ptotal, 'expression', v_row.roll->>'expression', 'message_id', v_row.id));
  end loop;

  -- One card per target, all with that same damage and each with its own save to roll later.
  foreach v_id in array v_ids loop
    select * into v_tgt from public.encounter_combatants where id = v_id;
    select * into v_tgt_token from public.tokens where id = v_tgt.token_id;
    insert into public.combat_attacks (
      campaign_id, encounter_id, attacker_combatant_id, target_combatant_id,
      attacker_label, target_label, attacker_character_id, target_character_id, attacker_user_id,
      visibility, label, range_kind, mode, auto_mode, reasons,
      attack_total, natural_roll, hit, crit, damage, damage_total,
      kind, slot_level, save_ability, save_dc, half_on_save, condition, condition_rounds)
    values (
      v_enc.campaign_id, v_enc.id, v_att.id, v_tgt.id,
      left(v_att_label, 120), left(coalesce(v_tgt_token.label, 'Target'), 120), v_att.character_id, v_tgt.character_id, v_user,
      v_vis_by_id->>(v_id::text), v_label, 'ranged', 'normal', 'normal', '{}',
      null, null, case when p_kind = 'auto' then true else null end, false, v_dmg, v_dmg_total,
      p_kind, p_slot_level, case when p_kind = 'save' then p_save_ability end, case when p_kind = 'save' then p_save_dc end,
      case when p_kind = 'save' then p_half_on_save else false end, p_condition, p_condition_rounds)
    returning * into v_card;
    return next v_card;
  end loop;
  return;
end;
$$;

revoke all on function public.combat_declare_cast(uuid, uuid[], text, text, text, int, boolean, jsonb, int, text, int, boolean) from public, anon;
grant execute on function public.combat_declare_cast(uuid, uuid[], text, text, text, int, boolean, jsonb, int, text, int, boolean) to authenticated;
