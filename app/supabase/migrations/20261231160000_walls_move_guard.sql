-- Walls stop a PLAYER token in the database too (follow-up of PR 84, which only checks in the browser).
--
-- WHAT THIS MIGRATION DOES
--   1. public.wall_segments_intersect(...): pure geometry, a port of segmentsIntersect in
--      app/src/lib/walls.ts (same EPS = 1e-9, same sign test, same touching rule: sharing an endpoint,
--      passing exactly through an endpoint or running along a segment counts as crossing).
--   2. public.token_move_blocked_by_wall(map, from cell, to cell, size): true when the straight line
--      between the CENTERS of the footprint (col + size / 2, row + size / 2, so a Large token uses the
--      center of its 2x2 block) meets a segment of public.map_walls that is a wall, a window or a
--      closed door. An open door blocks nothing. This is blocksMovement (= blocksCover) of walls.ts,
--      including the bounding box shortcut and the "same point never blocks" rule.
--   3. Two places call it, always for a non game master (current_user = 'authenticated' and not
--      is_campaign_dm), and never for an ethereal token (as in lib/moveWalls.ts):
--        a. tokens_z_require_move_approval(): the direct move of an owner on a map where approval is
--           OFF. The function is replaced with the same body plus the wall check (error
--           move_wall_blocked). With approval ON the direct move is still refused as before.
--        b. new BEFORE INSERT trigger token_move_requests_z_walls on token_move_requests: a request that
--           crosses a wall is refused when it is made (request_token_move and a hand-made REST insert
--           both go through it). The request is only judged when the caller owns the token; any other
--           insert is left to the existing policy, which refuses it with its usual error.
--   The game master is never stopped: GM direct moves and approve_token_move (which runs as the GM)
--   are not checked, so a GM can still approve a request on purpose. A request made before a wall was
--   drawn can therefore be approved by the GM; that is the GM's call, as in the browser.
--
-- DIFFERENCES FROM THE CLIENT (documented on purpose)
--   * The client uses the walls it has loaded; here the rows of map_walls are read under the caller's
--     own RLS (a player reads the walls of a map they can read, which is the only case where a move is
--     possible at all), so both sides see the same segments.
--   * Only the straight line between the centers is judged, like the client. A path around a corner
--     is not simulated by either side (the move is a jump to the destination cell).
--   * The token size comes from tokens.size_cells (the client reads the same column).
--   * When the map changes together with the position the wall check is skipped: only the game master
--     can do that through the existing column rules.
--   * approve_token_move is not changed: it does not re-check walls (see above).
--   * Floating point: both sides use double precision with the same EPS, but JS and Postgres may round
--     the last bit of a cross product differently on fractional wall corners; a segment that touches
--     the line within 1e-9 is the only case that could differ.
--
-- ROLLBACK (a new migration, idempotent):
--   drop trigger if exists token_move_requests_z_walls on public.token_move_requests;
--   drop function if exists public.token_move_requests_z_walls();
--   -- re-create public.tokens_z_require_move_approval() with the body of 20261228150100
--   -- (without the wall check), then:
--   drop function if exists public.token_move_blocked_by_wall(uuid, int, int, int, int, numeric);
--   drop function if exists public.wall_segments_intersect(double precision, double precision, double precision, double precision, double precision, double precision, double precision, double precision);
-- Apply by hand to production, as a single file, only with the owner's authorization.

begin;

-- 1. Geometry ---------------------------------------------------------------------------------
create function public.wall_segments_intersect(
  ax double precision, ay double precision, bx double precision, by_ double precision,
  cx double precision, cy double precision, dx double precision, dy double precision
) returns boolean
language plpgsql
immutable
security invoker
set search_path = public
as $$
declare
  eps constant double precision := 1e-9;
  c1 double precision := (bx - ax) * (cy - ay) - (by_ - ay) * (cx - ax);
  c2 double precision := (bx - ax) * (dy - ay) - (by_ - ay) * (dx - ax);
  c3 double precision := (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
  c4 double precision := (dx - cx) * (by_ - cy) - (dy - cy) * (bx - cx);
  d1 int := case when c1 > eps then 1 when c1 < -eps then -1 else 0 end;
  d2 int := case when c2 > eps then 1 when c2 < -eps then -1 else 0 end;
  d3 int := case when c3 > eps then 1 when c3 < -eps then -1 else 0 end;
  d4 int := case when c4 > eps then 1 when c4 < -eps then -1 else 0 end;
begin
  if d1 * d2 < 0 and d3 * d4 < 0 then
    return true;
  end if;
  -- c on a-b, d on a-b, a on c-d, b on c-d (collinear and inside the bounding box)
  if d1 = 0 and least(ax, bx) - eps <= cx and cx <= greatest(ax, bx) + eps
     and least(ay, by_) - eps <= cy and cy <= greatest(ay, by_) + eps then
    return true;
  end if;
  if d2 = 0 and least(ax, bx) - eps <= dx and dx <= greatest(ax, bx) + eps
     and least(ay, by_) - eps <= dy and dy <= greatest(ay, by_) + eps then
    return true;
  end if;
  if d3 = 0 and least(cx, dx) - eps <= ax and ax <= greatest(cx, dx) + eps
     and least(cy, dy) - eps <= ay and ay <= greatest(cy, dy) + eps then
    return true;
  end if;
  if d4 = 0 and least(cx, dx) - eps <= bx and bx <= greatest(cx, dx) + eps
     and least(cy, dy) - eps <= by_ and by_ <= greatest(cy, dy) + eps then
    return true;
  end if;
  return false;
end;
$$;

create function public.token_move_blocked_by_wall(
  p_map_id uuid, p_from_col int, p_from_row int, p_to_col int, p_to_row int, p_size numeric
) returns boolean
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  eps constant double precision := 1e-9;
  half double precision := coalesce(p_size, 1)::double precision / 2;
  fx double precision := p_from_col + half;
  fy double precision := p_from_row + half;
  tx double precision := p_to_col + half;
  ty double precision := p_to_row + half;
begin
  -- same point: nothing to cross (anyCrossing in walls.ts)
  if abs(fx - tx) < eps and abs(fy - ty) < eps then
    return false;
  end if;
  return exists (
    select 1
      from public.map_walls w
     where w.map_id = p_map_id
       -- wallBlocksCover: wall, window, closed door (an open door lets the token pass)
       and (w.kind in ('wall', 'window') or (w.kind = 'door' and not w.door_open))
       -- bounding box shortcut of anyCrossing
       and greatest(w.x1, w.x2) >= least(fx, tx) - eps and least(w.x1, w.x2) <= greatest(fx, tx) + eps
       and greatest(w.y1, w.y2) >= least(fy, ty) - eps and least(w.y1, w.y2) <= greatest(fy, ty) + eps
       and public.wall_segments_intersect(fx, fy, tx, ty, w.x1, w.y1, w.x2, w.y2)
  );
end;
$$;

-- Pure helpers that write nothing; the trigger functions below run as the caller and need EXECUTE.
revoke all on function public.wall_segments_intersect(double precision, double precision, double precision, double precision, double precision, double precision, double precision, double precision) from public, anon;
revoke all on function public.token_move_blocked_by_wall(uuid, int, int, int, int, numeric) from public, anon;
grant execute on function public.wall_segments_intersect(double precision, double precision, double precision, double precision, double precision, double precision, double precision, double precision) to authenticated;
grant execute on function public.token_move_blocked_by_wall(uuid, int, int, int, int, numeric) to authenticated;

-- 2a. Direct move (approval OFF) --------------------------------------------------------------
-- Same body as 20261228150100 plus the wall check. The trigger itself is unchanged.
create or replace function public.tokens_z_require_move_approval() returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if current_user = 'authenticated' and not public.is_campaign_dm(old.campaign_id) then
    if not exists (select 1 from public.maps m where m.id = new.map_id and not m.require_move_approval) then
      raise exception 'move_requires_approval' using errcode = '42501';
    end if;
    if old.map_id = new.map_id
       and not old.ethereal
       and public.token_move_blocked_by_wall(new.map_id, old.grid_col, old.grid_row, new.grid_col, new.grid_row, old.size_cells) then
      raise exception 'move_wall_blocked';
    end if;
  end if;
  return new;
end;
$$;

-- 2b. Requests ---------------------------------------------------------------------------------
create function public.token_move_requests_z_walls() returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_size numeric;
  v_ethereal boolean;
begin
  if current_user <> 'authenticated' or public.is_campaign_dm(new.campaign_id) then
    return new;
  end if;
  select t.size_cells, t.ethereal into v_size, v_ethereal
    from public.tokens t
   where t.id = new.token_id and t.map_id = new.map_id and t.owner_user_id = auth.uid();
  if not found or v_ethereal then
    return new; -- not the caller's token (the insert policy decides) or an ethereal token
  end if;
  if public.token_move_blocked_by_wall(new.map_id, new.from_col, new.from_row, new.to_col, new.to_row, v_size) then
    raise exception 'move_wall_blocked';
  end if;
  return new;
end;
$$;
revoke all on function public.token_move_requests_z_walls() from public, anon, authenticated;
create trigger token_move_requests_z_walls
  before insert on public.token_move_requests
  for each row execute function public.token_move_requests_z_walls();

commit;
