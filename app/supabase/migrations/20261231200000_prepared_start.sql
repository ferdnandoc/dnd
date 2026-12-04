-- One-click Start of a prepared encounter (draft), and a guard on open_encounter.
-- Spec: docs/superpowers/specs/2026-12-04-encontros-preparados-design.md (owner decisions Q1, Q3, Q8).
--
-- WHAT THIS CHANGES
--   1. open_encounter(p_map_id) now IGNORES tokens listed in prepared_encounter_tokens. Without
--      this, an encounter opened on a map that holds drafts would enrol the HIDDEN monsters of
--      those drafts (the previous body enrolled every monster/npc/player token of the map).
--      Everything else in the function is unchanged.
--   2. start_prepared_encounter(p_prepared_encounter_id) opens an encounter on the draft's map
--      and enrols ONLY the tokens linked to that draft plus the player character tokens of the
--      map, with hit points and armor class from the bestiary (same insert as open_encounter).
--      Then it releases the draft tokens: it records last_started_at and started_encounter_id on
--      the draft and deletes the draft's rows in prepared_encounter_tokens, so deleting the draft
--      later no longer removes tokens that are now combatants.
--
-- HIT POINTS (hp_mode)
--   The server always writes the bestiary average (compendium_monsters.hit_points), exactly like
--   open_encounter. Rolled hit points ('rolled' mode) are rolled by the client (rollHitPoints in
--   src/lib/combat.ts, the same code EncounterBuilder uses) and written to
--   encounter_combatant_stats right after Start. The server adds no new randomness: it stays
--   deterministic and testable, and if the client step fails the encounter keeps average HP.
--
-- TOKENS STAY HIDDEN (owner decision): visible_to_players is not touched. The game master
-- reveals them with the existing tools.
--
-- SECURITY INVOKER: the DM-only policies of prepared_encounters, tokens, encounters and the combat
-- tables keep deciding what is allowed. A player or anon reads no draft and has no execute grant.
--
-- ROLLBACK (a new migration, as postgres, one transaction). It drops the new function and
-- restores the previous open_encounter body, copied here:
--   begin;
--   drop function public.start_prepared_encounter(uuid);
--   create or replace function public.open_encounter(p_map_id uuid)
--   returns uuid
--   language plpgsql
--   security invoker
--   set search_path = public
--   as $fn$
--   declare
--     v_campaign uuid;
--     v_id uuid;
--   begin
--     select m.campaign_id into v_campaign from public.maps m where m.id = p_map_id;
--     if v_campaign is null or not public.is_campaign_dm(v_campaign) then
--       raise exception 'not the campaign dm';
--     end if;
--     select e.id into v_id from public.encounters e where e.map_id = p_map_id and e.status = 'active';
--     if found then
--       return v_id;
--     end if;
--     begin
--       insert into public.encounters (campaign_id, map_id) values (v_campaign, p_map_id) returning id into v_id;
--     exception when unique_violation then
--       select e.id into v_id from public.encounters e where e.map_id = p_map_id and e.status = 'active';
--       return v_id;
--     end;
--     insert into public.encounter_combatants (encounter_id, token_id, turn_order)
--     select v_id, t.id, (row_number() over (order by t.created_at, t.id) - 1)::int
--       from public.tokens t
--      where t.map_id = p_map_id
--        and (t.kind in ('player', 'monster', 'npc') or t.monster_slug is not null or t.character_id is not null)
--      order by t.created_at, t.id;
--     insert into public.encounter_combatant_stats (combatant_id, hp, hp_max, ac)
--     select ec.id, least(m.hit_points, 10000), least(m.hit_points, 10000),
--            case when m.armor_class between 0 and 50 then m.armor_class end
--       from public.encounter_combatants ec
--       join public.compendium_monsters m on m.slug = ec.monster_slug
--      where ec.encounter_id = v_id and m.hit_points >= 1;
--     return v_id;
--   end;
--   $fn$;
--   commit;
-- Encounters already created by start_prepared_encounter are ordinary rows and stay valid.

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
     -- Hidden tokens of prepared encounters are not part of an ad-hoc encounter.
     and not exists (select 1 from public.prepared_encounter_tokens l where l.token_id = t.id)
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

create or replace function public.start_prepared_encounter(p_prepared_encounter_id uuid)
returns table (out_encounter_id uuid)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_draft public.prepared_encounters;
  v_id uuid;
begin
  -- RLS lets only the campaign DM read the row; anyone else gets the same error.
  select * into v_draft from public.prepared_encounters p where p.id = p_prepared_encounter_id;
  if not found or not public.is_campaign_dm(v_draft.campaign_id) then
    raise exception 'not the campaign dm';
  end if;
  if v_draft.map_id is null then
    raise exception 'prepared encounter has no map';
  end if;

  if exists (select 1 from public.encounters e where e.map_id = v_draft.map_id and e.status = 'active') then
    raise exception 'map already has an active encounter';
  end if;

  begin
    insert into public.encounters (campaign_id, map_id) values (v_draft.campaign_id, v_draft.map_id)
    returning id into v_id;
  exception when unique_violation then
    raise exception 'map already has an active encounter';
  end;

  insert into public.encounter_combatants (encounter_id, token_id, turn_order)
  select v_id, t.id, (row_number() over (order by t.created_at, t.id) - 1)::int
    from public.tokens t
   where t.map_id = v_draft.map_id
     and (
       t.id in (select l.token_id from public.prepared_encounter_tokens l where l.prepared_encounter_id = v_draft.id)
       or ((t.kind = 'player' or t.character_id is not null)
           and not exists (select 1 from public.prepared_encounter_tokens l2 where l2.token_id = t.id))
     )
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

  -- Release the tokens: from now on they are plain combatants, and deleting the draft leaves them alone.
  update public.prepared_encounters
     set last_started_at = now(), started_encounter_id = v_id
   where id = v_draft.id;
  delete from public.prepared_encounter_tokens l where l.prepared_encounter_id = v_draft.id;

  out_encounter_id := v_id;
  return next;
end;
$$;

revoke all on function public.start_prepared_encounter(uuid) from public, anon;
grant execute on function public.start_prepared_encounter(uuid) to authenticated;
