-- Combat phase B: add_encounter_monsters drops a list of compendium monsters
-- on a map in one transaction (token, combatant and DM-only stats per monster).
-- SECURITY INVOKER: the table policies (DM only) and the size trigger on tokens
-- keep deciding what is allowed, so this function opens no path for players.
--
-- Coordinates are only bounded to 0..999 here (the plan's limit). Keeping a token
-- inside the real map grid is the client's job (placeTokens in combat.ts, B4).

create or replace function public.add_encounter_monsters(p_map_id uuid, p_monsters jsonb)
returns setof uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_campaign uuid;
  v_encounter uuid;
  v_base int;
  v_pos int := 0;
  v_item jsonb;
  v_slug text;
  v_label text;
  v_col numeric;
  v_row numeric;
  v_hp numeric;
  v_color text;
  v_visible boolean;
  v_monster public.compendium_monsters;
  v_token uuid;
  v_combatant uuid;
begin
  select m.campaign_id into v_campaign from public.maps m where m.id = p_map_id;
  if v_campaign is null or not public.is_campaign_dm(v_campaign) then
    raise exception 'not the campaign dm';
  end if;

  if p_monsters is null or jsonb_typeof(p_monsters) <> 'array' then
    raise exception 'invalid monsters';
  end if;
  if jsonb_array_length(p_monsters) > 50 then
    raise exception 'too many monsters';
  end if;
  if jsonb_array_length(p_monsters) < 1 then
    raise exception 'invalid monsters';
  end if;

  v_encounter := public.open_encounter(p_map_id);

  -- Serialize concurrent calls on the same encounter so turn_order stays unique.
  perform 1 from public.encounters e where e.id = v_encounter and e.status = 'active' for update;
  if not found then
    raise exception 'encounter is not active';
  end if;

  select coalesce(max(ec.turn_order), -1) + 1 into v_base
    from public.encounter_combatants ec where ec.encounter_id = v_encounter;
  if v_base + jsonb_array_length(p_monsters) - 1 > 999 then
    raise exception 'too many combatants';
  end if;

  for v_item in select value from jsonb_array_elements(p_monsters) loop
    if jsonb_typeof(v_item) <> 'object'
       or jsonb_typeof(v_item -> 'monster_slug') is distinct from 'string'
       or jsonb_typeof(v_item -> 'label') is distinct from 'string'
       or jsonb_typeof(v_item -> 'grid_col') is distinct from 'number'
       or jsonb_typeof(v_item -> 'grid_row') is distinct from 'number'
       or jsonb_typeof(v_item -> 'hp_max') is distinct from 'number'
       or jsonb_typeof(v_item -> 'visible_to_players') is distinct from 'boolean'
       or jsonb_typeof(v_item -> 'color') is distinct from 'string' then
      raise exception 'invalid monsters';
    end if;

    v_slug := v_item ->> 'monster_slug';
    v_label := btrim(v_item ->> 'label');
    v_col := (v_item ->> 'grid_col')::numeric;
    v_row := (v_item ->> 'grid_row')::numeric;
    v_hp := (v_item ->> 'hp_max')::numeric;
    v_visible := (v_item ->> 'visible_to_players')::boolean;
    v_color := v_item ->> 'color';

    -- btrim only strips spaces, so a label of tabs or line breaks keeps its control
    -- characters and is refused here, like any label with a control character inside.
    if char_length(v_label) not between 1 and 80
       or v_label ~ '[[:cntrl:]]'
       or char_length(v_slug) not between 1 and 120
       or v_col <> trunc(v_col) or v_col not between 0 and 999
       or v_row <> trunc(v_row) or v_row not between 0 and 999
       or v_hp <> trunc(v_hp) or v_hp not between 1 and 10000
       or v_color !~ '^#[0-9a-fA-F]{6}$' then
      raise exception 'invalid monsters';
    end if;

    select * into v_monster from public.compendium_monsters m where m.slug = v_slug;
    if not found then
      raise exception 'unknown monster %', v_slug;
    end if;

    insert into public.tokens
      (map_id, campaign_id, kind, label, color, grid_col, grid_row, creature_size,
       monster_slug, visible_to_players, created_by)
    values
      (p_map_id, v_campaign, 'monster', v_label, v_color, v_col::int, v_row::int, v_monster.size,
       v_slug, v_visible, auth.uid())
    returning id into v_token;

    insert into public.encounter_combatants (encounter_id, token_id, turn_order)
    values (v_encounter, v_token, v_base + v_pos)
    returning id into v_combatant;

    insert into public.encounter_combatant_stats (combatant_id, hp, hp_max, ac)
    values (
      v_combatant, v_hp::int, v_hp::int,
      case when v_monster.armor_class between 0 and 50 then v_monster.armor_class end
    );

    v_pos := v_pos + 1;
    return next v_combatant;
  end loop;
end;
$$;

revoke all on function public.add_encounter_monsters(uuid, jsonb) from public, anon;
grant execute on function public.add_encounter_monsters(uuid, jsonb) to authenticated;
