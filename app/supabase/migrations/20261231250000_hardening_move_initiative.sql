-- Fluxo G (endurecimento): approve_token_move rechecks walls, and the own-initiative bonus is validated.
--
-- WHAT THIS MIGRATION DOES
--   1. public.approve_token_move(uuid): same body as 20261228150100 plus a wall check. Before this the
--      game master approving a request ran no wall test (20261231160000 only guarded the player's own
--      request and direct move), so a request made before a wall was drawn, or one hand-made around the
--      trigger, could still be approved across a wall. Now, when the token is not ethereal and
--      public.token_move_blocked_by_wall (the SAME function of 20261231160000, same geometry as
--      lib/moveWalls.ts) says the straight line from the origin cell to the destination crosses a wall,
--      a window or a closed door, the token is NOT moved and the request turns 'stale', exactly as it
--      already does for a locked token or a token that left the origin cell. The GM who really wants the
--      move drags the token directly (the GM is never stopped by walls) or opens the door first.
--      This reverses the decision written in 20261231160000 ("a GM can still approve a request on
--      purpose"): the approval button now follows the walls like the player does. The owner sees the
--      usual "Move request is out of date. Drag the token again." message (the status is the only
--      signal; there is no new status value, so no client and no check constraint changes).
--   2. public.combat_set_own_initiative(uuid, int, int): same signature and same checks as
--      20261231170000, plus two checks made in the database from the character's own sheet:
--        a. the bonus must equal the sheet initiative: floor((dex_score - 10) / 2) + initiative_bonus,
--           the same sum computeSheet (lib/sheet.ts) builds, clamped to the -20..30 the table accepts
--           (the client clamps the same way in clampOwnInitiative). A client can no longer report a
--           bigger bonus than its sheet gives. Error: 'invalid initiative bonus'.
--        b. the roll must be a d20 plus that bonus: initiative - sheet bonus between 1 and 20.
--           Error: 'invalid initiative roll'. Both are checked after the "closed" and "already rolled"
--           errors, so those keep their messages.
--      KNOWN LIMIT: the d20 face is still rolled by roll_dice and reported by the client. The database
--      now refuses an impossible total (a 35 with +3) but cannot prove the player did not retry the
--      roll until a high face, or type a 20. The public roll_dice entry in the chat log is the audit
--      trail the GM can read. Closing it fully means rolling inside this function (or a nonce from
--      roll_dice), a bigger change left out on purpose.
--      Advantage on initiative is not offered by the app (d20Terms(bonus, 'normal')); if it ever is,
--      the face check stays valid because the total is still a single d20 face plus the bonus.
--
-- KNOWN LIMIT KEPT (documented, not fixed): the wall test is the straight line between the CENTERS of
-- the footprint (col + size / 2, row + size / 2). A drag that goes around a corner is not simulated and
-- a token larger than the gap can pass a narrow opening; the jump is judged only by its two ends.
-- Floating point: JS and Postgres may round the last bit of a cross product differently on fractional
-- wall corners (only a segment within 1e-9 of the line could differ).
--
-- ROLLBACK (a new migration, idempotent):
--   -- re-create public.approve_token_move(uuid) with the body of 20261228150100 (no wall check) and
--   -- public.combat_set_own_initiative(uuid, int, int) with the body of 20261231170000 (no sheet check).
--   -- Nothing else is created or dropped here, so nothing else needs undoing.
-- Apply by hand to production, as a single file, only with the owner's authorization.

begin;

-- 1. approve_token_move ------------------------------------------------------------------------
create or replace function public.approve_token_move(p_request_id uuid)
returns public.token_move_requests
language plpgsql
security invoker
set search_path = public
as $$
declare
  r public.token_move_requests;
  v_moved int;
  v_size numeric;
  v_ethereal boolean;
  v_blocked boolean := false;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  -- FOR UPDATE applies the SELECT and UPDATE policies: a player does not even find the row.
  select * into r from public.token_move_requests where id = p_request_id for update;
  if not found then
    raise exception 'move_request_not_found' using errcode = 'P0002';
  end if;
  if not public.is_campaign_dm(r.campaign_id) then
    raise exception 'move_gm_only' using errcode = '42501';
  end if;
  if r.status <> 'pending' then
    raise exception 'move_request_not_pending';
  end if;
  if r.expires_at <= now() then
    raise exception 'move_request_expired';
  end if;

  -- Walls: the same test the player's own move goes through (20261231160000). An ethereal token passes.
  select t.size_cells, t.ethereal into v_size, v_ethereal
    from public.tokens t
   where t.id = r.token_id and t.map_id = r.map_id;
  if found and not v_ethereal then
    v_blocked := public.token_move_blocked_by_wall(r.map_id, r.from_col, r.from_row, r.to_col, r.to_row, v_size);
  end if;

  if v_blocked then
    v_moved := 0; -- the request turns stale below and the token stays where it is
  else
    update public.tokens
       set grid_col = r.to_col, grid_row = r.to_row
     where id = r.token_id
       and map_id = r.map_id
       and owner_user_id = r.requested_by
       and not locked
       and grid_col = r.from_col
       and grid_row = r.from_row;
    get diagnostics v_moved = row_count;
  end if;

  update public.token_move_requests
     set status = case when v_moved = 1 then 'approved' else 'stale' end
   where id = r.id
  returning * into r;
  return r;
end;
$$;

-- 2. combat_set_own_initiative -----------------------------------------------------------------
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
  v_dex int;
  v_adjust int;
  v_sheet_bonus int;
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

  -- The bonus is the sheet's (Dex modifier plus the adjustment), not what the client says.
  -- floor() on a numeric matches Math.floor((score - 10) / 2) for negative scores too.
  v_sheet_bonus := floor((v_dex - 10) / 2.0)::int + v_adjust;
  if p_initiative_bonus <> least(30, greatest(-20, v_sheet_bonus)) then
    raise exception 'invalid initiative bonus';
  end if;
  -- A d20 face plus the sheet bonus (the unclamped one: only the stored bonus is clamped).
  if p_initiative - v_sheet_bonus < 1 or p_initiative - v_sheet_bonus > 20 then
    raise exception 'invalid initiative roll';
  end if;

  update public.encounter_combatants
     set initiative = p_initiative,
         initiative_bonus = p_initiative_bonus
   where id = p_combatant_id;
end;
$$;

revoke all on function public.combat_set_own_initiative(uuid, int, int) from public, anon;
grant execute on function public.combat_set_own_initiative(uuid, int, int) to authenticated;
revoke all on function public.approve_token_move(uuid) from public, anon;
grant execute on function public.approve_token_move(uuid) to authenticated;

commit;
