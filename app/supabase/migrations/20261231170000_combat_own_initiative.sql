-- Combat: a player rolls the initiative of their own character.
--
-- Until now only the campaign DM could write initiative (policy "dm manages
-- combatants" and combat_set_initiatives, which checks is_campaign_dm). This adds
-- one narrow door for players: combat_set_own_initiative(combatant, initiative,
-- bonus). The direct table write stays closed to players.
--
-- Rules enforced here (the database is the authority, the client only mirrors them):
--   * the caller is authenticated;
--   * the combatant is a player character (character_id is not null) whose sheet is
--     owned by the caller (characters.owner_user_id = auth.uid());
--   * the encounter is active and still in setup (round = 0, the same rule the app
--     uses in combatPhase);
--   * the combatant has no initiative yet (a player never overwrites a value, so the
--     DM can still correct one through combat_set_initiatives);
--   * initiative is within -50..100 and the bonus within -20..30 (the table checks).
-- Only initiative and initiative_bonus are written; turn_order is left to the DM,
-- whose "Start round 1" re-sorts the order.
--
-- Policies: no change. The existing select policy "members read visible combatants"
-- already lets a player read the combatants of the encounter whose tokens they can
-- see, so the setup list is hidden only by the client (InitiativeTracker).
--
-- Rollback:
--   drop function if exists public.combat_set_own_initiative(uuid, int, int);

create or replace function public.combat_set_own_initiative(
  p_combatant_id uuid,
  p_initiative int,
  p_initiative_bonus int default 0
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_character uuid;
  v_initiative int;
  v_round int;
  v_status text;
  v_owner uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;
  if p_initiative is null or p_initiative < -50 or p_initiative > 100
     or p_initiative_bonus is null or p_initiative_bonus < -20 or p_initiative_bonus > 30 then
    raise exception 'invalid initiative';
  end if;

  -- Lock the row so two concurrent rolls cannot both pass the "still null" check.
  select ec.character_id, ec.initiative, e.round, e.status
    into v_character, v_initiative, v_round, v_status
    from public.encounter_combatants ec
    join public.encounters e on e.id = ec.encounter_id
   where ec.id = p_combatant_id
     for update of ec;
  if not found or v_character is null then
    raise exception 'not allowed';
  end if;

  select c.owner_user_id into v_owner from public.characters c where c.id = v_character;
  if v_owner is distinct from v_uid then
    raise exception 'not allowed';
  end if;

  if v_status <> 'active' or v_round <> 0 then
    raise exception 'initiative is closed';
  end if;
  if v_initiative is not null then
    raise exception 'initiative already rolled';
  end if;

  update public.encounter_combatants
     set initiative = p_initiative,
         initiative_bonus = p_initiative_bonus
   where id = p_combatant_id;
end;
$$;

revoke all on function public.combat_set_own_initiative(uuid, int, int) from public, anon;
grant execute on function public.combat_set_own_initiative(uuid, int, int) to authenticated;
