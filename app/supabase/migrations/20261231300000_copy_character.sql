-- Fase 2, fluxo E: copiar um personagem para outra campanha do mesmo dono.
--
-- copy_character_to_campaign(p_character_id, p_campaign_id) copies the sheet, the items, the spells,
-- the spell slots and the saved macros of a campaign character into another campaign, in one
-- transaction. The copy is independent (no link back), like import_library_character.
--
-- SECURITY INVOKER on purpose: every read and write runs under the caller's own RLS.
--   * the source row must be one the caller OWNS (owner_user_id = auth.uid()). A game master reads
--     every sheet of their campaign through RLS, but cannot copy a player's sheet away: not found.
--   * the insert must pass the existing INSERT policy of public.characters (game master of the target
--     campaign, or a member of it who owns the new sheet). Not a member: 42501 and nothing is written.
--   * copying into the campaign the sheet already lives in is refused (22023), to keep this a move
--     between campaigns and not a "duplicate" button.
--
-- What is copied: the build (class, scores, proficiencies, text fields, attacks, adjustments, senses,
-- defenses, resources), the items with their equipped / attuned flags, the spells with prepared and
-- roll_config, the spell slot maxima and the macros.
-- What starts fresh: hit points at the maximum, no temporary hit points, no death saves, no
-- conditions, no concentration, no inspiration, hit dice and resources unspent, spell slots unspent.
-- Tokens, initiative and combat history are never copied.
--
-- Rollback (run as postgres):
--   drop function public.copy_character_to_campaign(uuid, uuid);

create or replace function public.copy_character_to_campaign(p_character_id uuid, p_campaign_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_src public.characters;
  v_id uuid := gen_random_uuid();
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  -- Runs under the caller's RLS and also requires ownership.
  select * into v_src from public.characters
   where id = p_character_id and owner_user_id = v_uid;
  if not found then
    raise exception 'character not found' using errcode = 'P0002';
  end if;

  if v_src.campaign_id = p_campaign_id then
    raise exception 'the character is already in this campaign' using errcode = '22023';
  end if;

  insert into public.characters (
    id, campaign_id, owner_user_id, created_by, name, race, class, background, alignment, level,
    str_score, dex_score, con_score, int_score, wis_score, cha_score,
    hit_points_max, hit_points_current, hit_points_temp, speed, hit_dice, hit_dice_used,
    saving_throw_proficiencies, skill_proficiencies, proficiencies_languages,
    personality_traits, ideals, bonds, flaws, equipment, features_traits, spells, defenses,
    spellcasting_ability, attacks, roll_adjustments, senses,
    initiative_bonus, proficiency_bonus_adjust, spell_save_dc_adjust, spell_attack_adjust, armor_class_adjust,
    resources)
  values (
    v_id, p_campaign_id, v_uid, v_uid, v_src.name, v_src.race, v_src.class, v_src.background, v_src.alignment, v_src.level,
    v_src.str_score, v_src.dex_score, v_src.con_score, v_src.int_score, v_src.wis_score, v_src.cha_score,
    v_src.hit_points_max, v_src.hit_points_max, 0, v_src.speed, v_src.hit_dice, 0,
    v_src.saving_throw_proficiencies, v_src.skill_proficiencies, v_src.proficiencies_languages,
    v_src.personality_traits, v_src.ideals, v_src.bonds, v_src.flaws, v_src.equipment, v_src.features_traits,
    v_src.spells, v_src.defenses,
    v_src.spellcasting_ability, v_src.attacks, v_src.roll_adjustments, v_src.senses,
    v_src.initiative_bonus, v_src.proficiency_bonus_adjust, v_src.spell_save_dc_adjust, v_src.spell_attack_adjust,
    v_src.armor_class_adjust,
    coalesce((
      select jsonb_agg(case when jsonb_typeof(r.value) = 'object' then r.value || '{"used":0}'::jsonb else r.value end
                       order by r.ord)
        from jsonb_array_elements(v_src.resources) with ordinality as r(value, ord)), '[]'::jsonb));

  insert into public.character_items
    (character_id, item_slug, custom_name, custom_notes, quantity, equipped, attuned, proficient, bonus)
  select v_id, item_slug, custom_name, custom_notes, quantity, equipped, attuned, proficient, bonus
    from public.character_items where character_id = p_character_id;

  insert into public.character_spells (character_id, spell_slug, prepared, roll_config)
  select v_id, spell_slug, prepared, roll_config
    from public.character_spells where character_id = p_character_id;

  insert into public.character_spell_slots (character_id, level, max, used)
  select v_id, level, max, 0
    from public.character_spell_slots where character_id = p_character_id;

  insert into public.character_macros (character_id, name, body)
  select v_id, name, body
    from public.character_macros where character_id = p_character_id;

  return v_id;
end;
$$;

revoke all on function public.copy_character_to_campaign(uuid, uuid) from public, anon;
grant execute on function public.copy_character_to_campaign(uuid, uuid) to authenticated;
