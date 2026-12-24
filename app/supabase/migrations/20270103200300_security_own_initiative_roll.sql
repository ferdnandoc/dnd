-- The server rolls the player's own initiative (security audit D5).
--
-- WHAT THIS MIGRATION DOES
--   combat_set_own_initiative took the total from the client, so a player could pick the d20. It is
--   replaced by combat_roll_own_initiative(), which rolls through roll_dice (the same public line in the
--   Table log) and stores the result in one call.
--
-- Deploy order: this migration first, the app right after. Between the two, the old "roll my
-- initiative" button fails and the game master can set the value.
--
-- ROLLBACK (run as postgres): drop function public.combat_roll_own_initiative(uuid); then re-create
-- combat_set_own_initiative from 20261231250000_hardening_move_initiative.sql.

begin;

drop function public.combat_set_own_initiative(uuid, int, int);

create function public.combat_roll_own_initiative(p_combatant_id uuid)
returns public.encounter_combatants
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_character uuid;
  v_token uuid;
  v_campaign uuid;
  v_initiative int;
  v_round int;
  v_status text;
  v_owner uuid;
  v_dex int;
  v_adjust int;
  v_bonus int;
  v_label text;
  v_terms jsonb;
  v_msg public.chat_messages;
  v_row public.encounter_combatants;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;

  -- Lock the row so two concurrent rolls cannot both pass the "still null" check.
  select ec.character_id, ec.token_id, e.campaign_id, ec.initiative, e.round, e.status
    into v_character, v_token, v_campaign, v_initiative, v_round, v_status
    from public.encounter_combatants ec
    join public.encounters e on e.id = ec.encounter_id
   where ec.id = p_combatant_id
     for update of ec;
  if not found or v_character is null then
    raise exception 'not allowed';
  end if;

  select c.owner_user_id, c.dex_score, c.initiative_bonus
    into v_owner, v_dex, v_adjust
    from public.characters c where c.id = v_character;
  if v_owner is distinct from v_uid then
    raise exception 'not allowed';
  end if;

  if v_status <> 'active' or v_round <> 0 then
    raise exception 'initiative is closed';
  end if;
  if v_initiative is not null then
    raise exception 'initiative already rolled';
  end if;

  -- floor() on a numeric matches Math.floor((score - 10) / 2) for negative scores too.
  v_bonus := floor((v_dex - 10) / 2.0)::int + v_adjust;
  select t.label into v_label from public.tokens t where t.id = v_token;

  v_terms := jsonb_build_array(jsonb_build_object('type', 'dice', 'sign', 1, 'count', 1, 'sides', 20, 'keep', null));
  if v_bonus <> 0 then
    v_terms := v_terms || jsonb_build_array(
      jsonb_build_object('type', 'const', 'sign', case when v_bonus < 0 then -1 else 1 end, 'value', abs(v_bonus)));
  end if;
  v_msg := public.roll_dice(v_campaign, v_terms, left(coalesce(v_label, 'Character') || ': Initiative', 200), 'public');

  update public.encounter_combatants
     set initiative = least(100, greatest(-50, (v_msg.roll ->> 'total')::int)),
         initiative_bonus = least(30, greatest(-20, v_bonus))
   where id = p_combatant_id
  returning * into v_row;
  return v_row;
end;
$$;

revoke all on function public.combat_roll_own_initiative(uuid) from public, anon;
grant execute on function public.combat_roll_own_initiative(uuid) to authenticated;

commit;
