-- Critical hit from N (decision of the owner, docs/superpowers/specs/2026-12-06-decisoes-automacao.md, item 1).
-- The sheet keeps "crit from" in its roll_adjustments JSON (no column); the client sends it to
-- combat_declare_attack as p_crit_min (15 to 20, default 20). A natural roll of p_crit_min or more that
-- hits is a critical hit and doubles the dice of the damage, like a natural 20.
--
-- Only the signature and the critical hit rule change. The function is recreated with one more
-- parameter at the end, with a default, so every call with the old eleven arguments (including the one
-- inside combat_declare_spell) keeps working. The old signature is dropped first, because an overload
-- would make those calls ambiguous.
--
-- Deploy order: this migration first, the app after (the app only sends p_crit_min for a sheet below 20).
--
-- ROLLBACK (run as postgres): recreate combat_declare_attack from 20261227120000_combat_targeted_attacks.sql
-- (eleven arguments), after dropping the twelve-argument one:
--   begin;
--   drop function public.combat_declare_attack(uuid, uuid, text, text, int, text, text, text[], jsonb, boolean, int, int);
--   -- then run the create function and grants of 20261227120000_combat_targeted_attacks.sql
--   commit;

drop function public.combat_declare_attack(uuid, uuid, text, text, int, text, text, text[], jsonb, boolean, int);

create or replace function public.combat_declare_attack(
  p_attacker    uuid,
  p_target      uuid,
  p_label       text,
  p_range       text,
  p_to_hit      int,
  p_mode        text,
  p_auto_mode   text,
  p_reasons     text[],
  p_damage      jsonb,
  p_secret      boolean default false,
  p_target_ac   int default null,
  p_crit_min    int default 20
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
  v_ac         int;
  v_visibility text;
  v_mod        int;
  v_terms      jsonb;
  v_row        public.chat_messages;
  v_total      int;
  v_att_msg    uuid;
  v_natural    int;
  v_hit        boolean;
  v_crit       boolean;
  v_part       jsonb;
  v_pterms     jsonb;
  v_pterm      jsonb;
  v_dmg        jsonb := '[]'::jsonb;
  v_dmg_total  int := 0;
  v_ptotal     int;
  v_type       text;
  v_label      text;
  v_card       public.combat_attacks;
begin
  if v_user is null then
    raise exception 'not signed in';
  end if;
  if p_attacker is null or p_target is null or p_attacker = p_target then
    raise exception 'invalid attack';
  end if;
  v_label := left(btrim(coalesce(p_label, '')), 80);
  if v_label = '' or p_range is null or p_range not in ('melee', 'ranged')
     or p_mode is null or p_mode not in ('normal', 'advantage', 'disadvantage')
     or p_auto_mode is null or p_auto_mode not in ('normal', 'advantage', 'disadvantage')
     or p_to_hit is null or p_to_hit < -30 or p_to_hit > 60
     or (p_target_ac is not null and (p_target_ac < 0 or p_target_ac > 50))
     or p_crit_min is null or p_crit_min < 15 or p_crit_min > 20 then
    raise exception 'invalid attack';
  end if;
  if p_reasons is null then
    p_reasons := '{}';
  end if;
  if cardinality(p_reasons) > 8 or exists (select 1 from unnest(p_reasons) r where r is null or char_length(r) > 80) then
    raise exception 'invalid attack';
  end if;

  -- Validate the whole damage input before anything is rolled. Dice counts are limited to 50 so
  -- that doubling them on a critical hit stays within the 100 dice roll_dice accepts.
  if p_damage is null or jsonb_typeof(p_damage) <> 'array' or jsonb_array_length(p_damage) > 6 then
    raise exception 'invalid attack';
  end if;
  for v_part in select value from jsonb_array_elements(p_damage) loop
    if jsonb_typeof(v_part) <> 'object'
       or jsonb_typeof(v_part->'type') is distinct from 'string'
       or jsonb_typeof(v_part->'terms') is distinct from 'array'
       or jsonb_array_length(v_part->'terms') < 1 or jsonb_array_length(v_part->'terms') > 20 then
      raise exception 'invalid attack';
    end if;
    for v_pterm in select value from jsonb_array_elements(v_part->'terms') loop
      if jsonb_typeof(v_pterm) <> 'object'
         or jsonb_typeof(v_pterm->'type') is distinct from 'string'
         or v_pterm->>'type' not in ('dice', 'const')
         or jsonb_typeof(v_pterm->'sign') is distinct from 'number'
         or (v_pterm->>'sign') not in ('1', '-1') then
        raise exception 'invalid attack';
      end if;
      if v_pterm->>'type' = 'const' then
        if jsonb_typeof(v_pterm->'value') is distinct from 'number'
           or (v_pterm->>'value') !~ '^[0-9]{1,5}$'
           or (v_pterm->>'value')::int > 10000 then
          raise exception 'invalid attack';
        end if;
      else
        if jsonb_typeof(v_pterm->'count') is distinct from 'number' or (v_pterm->>'count') !~ '^[0-9]{1,3}$'
           or jsonb_typeof(v_pterm->'sides') is distinct from 'number' or (v_pterm->>'sides') !~ '^[0-9]{1,4}$'
           or (v_pterm->>'count')::int < 1 or (v_pterm->>'count')::int > 50
           or (v_pterm->>'sides')::int < 2 or (v_pterm->>'sides')::int > 1000 then
          raise exception 'invalid attack';
        end if;
        if v_pterm->'keep' is not null and jsonb_typeof(v_pterm->'keep') <> 'null' then
          if jsonb_typeof(v_pterm->'keep') <> 'object'
             or jsonb_typeof(v_pterm->'keep'->'mode') is distinct from 'string'
             or (v_pterm->'keep'->>'mode') not in ('h', 'l')
             or jsonb_typeof(v_pterm->'keep'->'n') is distinct from 'number'
             or (v_pterm->'keep'->>'n') !~ '^[0-9]{1,3}$'
             or (v_pterm->'keep'->>'n')::int < 1
             or (v_pterm->'keep'->>'n')::int > (v_pterm->>'count')::int then
            raise exception 'invalid attack';
          end if;
        end if;
      end if;
    end loop;
  end loop;

  select * into v_att from public.encounter_combatants where id = p_attacker;
  select * into v_tgt from public.encounter_combatants where id = p_target;
  if v_att.id is null or v_tgt.id is null or v_att.encounter_id <> v_tgt.encounter_id then
    raise exception 'invalid attack';
  end if;
  select * into v_enc from public.encounters where id = v_att.encounter_id;
  if v_enc.status <> 'active' or not public.is_campaign_member(v_enc.campaign_id) then
    raise exception 'invalid attack';
  end if;

  v_dm := public.is_campaign_dm(v_enc.campaign_id);
  select * into v_att_token from public.tokens where id = v_att.token_id;
  select * into v_tgt_token from public.tokens where id = v_tgt.token_id;
  select m.visible_to_players into v_map_shown from public.maps m where m.id = v_enc.map_id;
  v_att_label := coalesce(v_att_token.label, 'Attacker');
  v_tgt_label := coalesce(v_tgt_token.label, 'Target');

  if v_dm then
    -- A card about a token the players cannot see (hidden, under the fog, or on a map they
    -- cannot see) is a GM card, whatever was asked: the public card would name it.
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
    -- A player attacks with a character of their own, at a visible monster or NPC. Visibility
    -- first, and one generic error for every refusal.
    if p_to_hit < -10 or p_to_hit > 20 then
      raise exception 'invalid attack';
    end if;
    if v_tgt_token.id is null
       or not coalesce(v_map_shown, false)
       or not v_tgt_token.visible_to_players
       or not public.token_cell_revealed(v_tgt_token.map_id, v_tgt_token.grid_col, v_tgt_token.grid_row) then
      raise exception 'invalid attack';
    end if;
    if v_att.character_id is null
       or not exists (select 1 from public.characters c where c.id = v_att.character_id and c.owner_user_id = v_user) then
      raise exception 'invalid attack';
    end if;
    if v_tgt.character_id is not null then
      raise exception 'invalid attack';
    end if;
    v_visibility := 'public';
  end if;

  -- The armor class is read here and never stored or returned.
  if v_tgt.character_id is not null then
    v_ac := case when v_dm then p_target_ac end;
  else
    select s.ac into v_ac from public.encounter_combatant_stats s where s.combatant_id = v_tgt.id;
  end if;

  -- Exhaustion: d20 tests are reduced by 2 per level.
  v_mod := p_to_hit - 2 * v_att.exhaustion;
  v_terms := jsonb_build_array(
    case when p_mode = 'normal'
      then jsonb_build_object('type', 'dice', 'sign', 1, 'count', 1, 'sides', 20, 'keep', null)
      else jsonb_build_object('type', 'dice', 'sign', 1, 'count', 2, 'sides', 20,
             'keep', jsonb_build_object('mode', case when p_mode = 'advantage' then 'h' else 'l' end, 'n', 1))
    end);
  if v_mod <> 0 then
    v_terms := v_terms || jsonb_build_array(
      jsonb_build_object('type', 'const', 'sign', case when v_mod < 0 then -1 else 1 end, 'value', abs(v_mod)));
  end if;

  v_row := public.roll_dice(
    v_enc.campaign_id, v_terms,
    left(v_att_label || ' -> ' || v_tgt_label || ': ' || v_label || ' attack', 200),
    v_visibility);
  v_total := (v_row.roll->>'total')::int;
  v_natural := (v_row.roll->'terms'->0->>'subtotal')::int;
  v_att_msg := v_row.id;

  v_hit := case
    when v_natural = 1 then false
    when v_natural = 20 then true
    when v_ac is null then null
    else v_total >= v_ac
  end;
  -- A natural roll of p_crit_min or more (20 unless the sheet says 19 or 18) that hits is a critical
  -- hit; only a natural 20 always hits. Within 5 feet a hit on a Paralyzed or Unconscious target is
  -- a critical hit. With an unknown armor class only a natural 20 (which always hits) is a critical hit.
  v_crit := coalesce(v_hit, false)
    and (v_natural >= p_crit_min or (p_range = 'melee' and v_tgt.conditions && array['paralyzed', 'unconscious']));

  if v_hit is distinct from false then
    for v_part in select value from jsonb_array_elements(p_damage) loop
      v_type := lower(left(btrim(v_part->>'type'), 30));
      v_pterms := '[]'::jsonb;
      for v_pterm in select value from jsonb_array_elements(v_part->'terms') loop
        if v_crit and v_pterm->>'type' = 'dice' then
          v_pterm := jsonb_set(v_pterm, '{count}', to_jsonb(((v_pterm->>'count')::int) * 2));
        end if;
        v_pterms := v_pterms || jsonb_build_array(v_pterm);
      end loop;
      v_row := public.roll_dice(
        v_enc.campaign_id, v_pterms,
        left(v_att_label || ' -> ' || v_tgt_label || ': ' || v_label || ' damage'
             || case when v_type <> '' then ' (' || v_type || ')' else '' end
             || case when v_crit then ', critical' else '' end, 200),
        v_visibility);
      v_ptotal := greatest((v_row.roll->>'total')::int, 0);
      v_dmg_total := least(v_dmg_total + v_ptotal, 100000);
      v_dmg := v_dmg || jsonb_build_array(jsonb_build_object(
        'type', v_type, 'total', v_ptotal, 'expression', v_row.roll->>'expression', 'message_id', v_row.id));
    end loop;
  end if;

  insert into public.combat_attacks (
    campaign_id, encounter_id, attacker_combatant_id, target_combatant_id,
    attacker_label, target_label, attacker_character_id, target_character_id, attacker_user_id,
    visibility, label, range_kind, mode, auto_mode, reasons,
    attack_message_id, attack_total, natural_roll, hit, crit, damage, damage_total)
  values (
    v_enc.campaign_id, v_enc.id, v_att.id, v_tgt.id,
    left(v_att_label, 120), left(v_tgt_label, 120), v_att.character_id, v_tgt.character_id, v_user,
    v_visibility, v_label, p_range, p_mode, p_auto_mode, p_reasons,
    v_att_msg,
    v_total, v_natural, v_hit, v_crit, v_dmg, v_dmg_total)
  returning * into v_card;

  return v_card;
end;
$$;

revoke all on function public.combat_declare_attack(uuid, uuid, text, text, int, text, text, text[], jsonb, boolean, int, int) from public, anon;
grant execute on function public.combat_declare_attack(uuid, uuid, text, text, int, text, text, text[], jsonb, boolean, int, int) to authenticated;
