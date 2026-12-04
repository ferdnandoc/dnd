-- One-click start of an installed adventure encounter.
-- Spec: docs/superpowers/specs/2026-12-04-encontros-preparados-design.md (section 3.3, Q3, Q4, Q6).
--
-- start_adventure_encounter(p_adventure_encounter_id) opens an encounter on the map of the
-- adventure encounter and enrols ONLY the tokens that encounter lists (token_keys, resolved
-- through adventure_objects) plus the player character tokens of that map. open_encounter
-- would enrol every token of the map, which pulls in the other encounters of the same scene.
-- Hit points and armor class come from the bestiary, exactly as open_encounter does.
--
-- Returns the new encounter id and how many listed tokens were skipped (deleted by the game
-- master, or never installed). It does NOT touch tokens.visible_to_players: tokens stay as
-- the adventure package defined them (hidden by default); the game master reveals them.
--
-- SECURITY INVOKER: the DM-only policies of adventure_encounters, adventure_objects, tokens,
-- encounters and the combat tables keep deciding what is allowed. A player or anon reads no
-- adventure_encounters row and has no execute grant.
--
-- ROLLBACK (the function creates no table and changes no data model):
--   drop function public.start_adventure_encounter(uuid);
-- Encounters already created by it are ordinary rows of encounters and stay valid.

create or replace function public.start_adventure_encounter(p_adventure_encounter_id uuid)
returns table (out_encounter_id uuid, out_skipped_tokens int)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_ae public.adventure_encounters;
  v_scene text;
  v_id uuid;
  v_expected int;
  v_tokens uuid[];
begin
  -- RLS lets only the campaign DM read the row; anyone else gets the same error.
  select * into v_ae from public.adventure_encounters ae where ae.id = p_adventure_encounter_id;
  if not found or not public.is_campaign_dm(v_ae.campaign_id) then
    raise exception 'not the campaign dm';
  end if;

  if exists (select 1 from public.encounters e where e.map_id = v_ae.map_id and e.status = 'active') then
    raise exception 'map already has an active encounter';
  end if;

  -- Key of the scene this encounter belongs to: source_key of a token is '<scene>/<token>#<n>'.
  select o.source_key into v_scene from public.adventure_objects o
   where o.install_id = v_ae.install_id and o.object_type = 'scene' and o.target_id = v_ae.map_id
   limit 1;

  -- Installed positions of the listed tokens (one object row per position).
  select coalesce(sum(greatest(x.n, 1)), 0)::int into v_expected
    from (
      select k.key, (
        select count(*) from public.adventure_objects o
         where o.install_id = v_ae.install_id and o.object_type = 'token'
           and (v_scene is null or split_part(o.source_key, '/', 1) = v_scene)
           and regexp_replace(substring(o.source_key from position('/' in o.source_key) + 1), '#[0-9]+$', '') = k.key
      ) as n
        from unnest(v_ae.token_keys) as k(key)
    ) x;

  -- Tokens that still exist on this map (a token the DM deleted, or moved to another map, is skipped).
  select coalesce(array_agg(t.id), '{}') into v_tokens
    from public.adventure_objects o
    join public.tokens t on t.id = o.target_id
   where o.install_id = v_ae.install_id
     and o.object_type = 'token'
     and (v_scene is null or split_part(o.source_key, '/', 1) = v_scene)
     and regexp_replace(substring(o.source_key from position('/' in o.source_key) + 1), '#[0-9]+$', '') = any (v_ae.token_keys)
     and t.map_id = v_ae.map_id
     and t.campaign_id = v_ae.campaign_id;

  begin
    insert into public.encounters (campaign_id, map_id) values (v_ae.campaign_id, v_ae.map_id)
    returning id into v_id;
  exception when unique_violation then
    raise exception 'map already has an active encounter';
  end;

  insert into public.encounter_combatants (encounter_id, token_id, turn_order)
  select v_id, t.id, (row_number() over (order by t.created_at, t.id) - 1)::int
    from public.tokens t
   where t.map_id = v_ae.map_id
     and (t.id = any (v_tokens) or t.kind = 'player' or t.character_id is not null)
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

  out_encounter_id := v_id;
  out_skipped_tokens := greatest(v_expected - coalesce(cardinality(v_tokens), 0), 0);
  return next;
end;
$$;

revoke all on function public.start_adventure_encounter(uuid) from public, anon;
grant execute on function public.start_adventure_encounter(uuid) to authenticated;
