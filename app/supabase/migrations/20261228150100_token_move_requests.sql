-- Movement with game master approval (design: docs/superpowers/specs/2026-12-03-movimento-aprovado-design.md).
--
-- PERMISSION CHANGE. Before: the owner of an unlocked token could UPDATE its position directly
-- (policy "owner can move their unlocked token"). After: a BEFORE UPDATE trigger on tokens refuses a
-- change of grid_col or grid_row by a non game master unless the map has
-- maps.require_move_approval = false (error move_requires_approval, 42501; the policy and the
-- light and flying edits of the owner are untouched). With it true (the default, so EVERY existing map starts
-- requiring approval) a player asks through token_move_requests and the game master approves.
-- The game master (policy "dm manages tokens") always moves directly. Apply by hand to production,
-- as a single file, after review, and not in the middle of a game session.
--
-- DEPLOY ORDER (owner decision: every existing map also starts with approval ON). Apply this file
-- together with, or right after, the deploy of the app that understands it, and ask everyone with
-- the table open to reload: an old client that still drags tokens directly gets "Could not move the
-- token" (the database now refuses with move_requires_approval) until it reloads. Do not apply it first and leave the old
-- app running. A map that should stay free: update maps set require_move_approval = false where id = ...
--
-- Decisions kept in the file: approve_token_move also refuses a LOCKED token (the request turns
-- stale: a GM who locked it meanwhile did not mean to allow the move); decline_token_move accepts an
-- expired request (declining only closes it); the guard refuses 'approved' unless the token really is
-- on the request's map and destination cell; a change of owner or map of a token drops its requests.
-- Never set REPLICA IDENTITY FULL on token_move_requests: Realtime DELETE events are not filtered by
-- RLS and would then carry the whole row (positions) to every subscriber; with the default identity
-- they carry only the id (tested through pg_class.relreplident = 'd').
--
-- No SECURITY DEFINER is added. The functions and triggers of this file are SECURITY INVOKER: the
-- security lives in the table policies and in the granted columns, so a direct REST call has no path
-- the functions do not have. They call existing SECURITY DEFINER helpers (not changed here):
-- is_campaign_dm, is_campaign_member and token_cell_revealed (fog rule); has_site_invite is only used
-- by the existing tokens policies. Hidden scene: with approval OFF a player who cannot read the map
-- also cannot move the token (new, fails closed; the old policy allowed it).
--
-- ROLLBACK (run as postgres, in this order; restores the previous behaviour and drops the data):
--   begin;
--   drop trigger if exists maps_clear_move_requests on public.maps;
--   drop function if exists public.maps_clear_move_requests();
--   drop trigger if exists tokens_clear_move_requests on public.tokens;
--   drop function if exists public.tokens_clear_move_requests();
--   drop function if exists public.request_token_move(uuid, int, int);
--   drop function if exists public.approve_token_move(uuid);
--   drop function if exists public.decline_token_move(uuid);
--   do $r$ begin
--     if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'token_move_requests') then
--       alter publication supabase_realtime drop table public.token_move_requests;
--     end if;
--   end $r$;
--   drop table if exists public.token_move_requests;
--   drop function if exists public.token_move_requests_guard();
--   drop trigger if exists tokens_z_require_move_approval on public.tokens;
--   drop function if exists public.tokens_z_require_move_approval();
--   alter table public.maps drop column if exists require_move_approval;
--   commit;
-- Roll the app back first (it reads the column and calls the functions).

begin;

-- 1. Per map setting ------------------------------------------------------------------------
alter table public.maps add column require_move_approval boolean not null default true;

-- 2. The permission change: a player moves directly only where approval is not required.
-- The trigger has no column list on purpose and is named tokens_z_... so it fires LAST among the
-- BEFORE UPDATE triggers of tokens (Postgres runs them in name order): it then judges the final
-- NEW position, even if an earlier trigger changed it, and it fires on any statement that changes
-- the position, whatever columns the UPDATE names (upsert included).
-- The policy "owner can move their unlocked token" is NOT touched: since 20261225120000 the owner
-- also edits light_bright_ft, light_dim_ft and flying through it, and that must keep working on a
-- map that requires approval. Only the POSITION is gated, by a trigger that sits next to
-- tokens_guard_owner_columns (which stays as the lights migration left it). The map is read under
-- the caller's own RLS, so a map the player cannot read (hidden scene) also blocks the move:
-- it fails closed: a hidden map blocks the owner even with approval OFF (the same rule that already
-- blocks them from reading it). The game master of the campaign (and the postgres role) is never
-- blocked; being the game master of ANOTHER campaign does not help.
create function public.tokens_z_require_move_approval() returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if current_user = 'authenticated' and not public.is_campaign_dm(old.campaign_id)
     and not exists (select 1 from public.maps m where m.id = new.map_id and not m.require_move_approval) then
    raise exception 'move_requires_approval' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function public.tokens_z_require_move_approval() from public, anon, authenticated;
create trigger tokens_z_require_move_approval
  before update on public.tokens
  for each row
  when (old.grid_col is distinct from new.grid_col or old.grid_row is distinct from new.grid_row)
  execute function public.tokens_z_require_move_approval();

-- 3. Requests ----------------------------------------------------------------------------------
-- One live row per token: a new request deletes the token's older rows (pending or resolved).
-- Resolved rows stay only until then, so the owner receives the outcome through Realtime.
create table public.token_move_requests (
  id            uuid primary key default gen_random_uuid(),
  campaign_id   uuid not null references public.campaigns(id) on delete cascade,
  map_id        uuid not null references public.maps(id) on delete cascade,
  token_id      uuid not null references public.tokens(id) on delete cascade,
  requested_by  uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  from_col      int not null check (from_col between 0 and 999),
  from_row      int not null check (from_row between 0 and 999),
  to_col        int not null check (to_col between 0 and 999),
  to_row        int not null check (to_row between 0 and 999),
  status        text not null default 'pending' check (status in ('pending', 'approved', 'declined', 'stale')),
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null default now() + interval '30 minutes',
  resolved_at   timestamptz,
  resolved_by   uuid references public.profiles(id) on delete set null,
  check (from_col <> to_col or from_row <> to_row),
  check ((status = 'pending') = (resolved_at is null))
);

-- The database itself allows one pending request per token.
create unique index token_move_requests_one_pending on public.token_move_requests (token_id) where status = 'pending';
create index token_move_requests_map_idx on public.token_move_requests (map_id, status);
create index token_move_requests_requester_idx on public.token_move_requests (requested_by);

alter table public.token_move_requests enable row level security;

-- Grants first: nothing for anon; a player inserts only the six columns that describe the move
-- (status, expires_at and requested_by come from defaults, so they cannot be forged) and nobody
-- but a game master updates, and only the status column.
revoke all on public.token_move_requests from public, anon, authenticated;
grant select on public.token_move_requests to authenticated;
grant insert (campaign_id, map_id, token_id, from_col, from_row, to_col, to_row) on public.token_move_requests to authenticated;
grant update (status) on public.token_move_requests to authenticated;
grant delete on public.token_move_requests to authenticated;

create policy "dm or requester reads move requests" on public.token_move_requests for select to authenticated
  using (
    public.is_campaign_dm(campaign_id)
    or (requested_by = auth.uid() and public.is_campaign_member(campaign_id))
  );

-- The owner asks for a move of their own, unlocked token, from where it really is, on a map that
-- requires approval, to a cell that is not under unrevealed fog (token_cell_revealed is the same
-- rule that hides tokens from players). The token subquery runs under the caller's RLS.
create policy "owner requests a move of their token" on public.token_move_requests for insert to authenticated
  with check (
    requested_by = auth.uid()
    and status = 'pending'
    and public.is_campaign_member(token_move_requests.campaign_id)
    and exists (
      select 1
        from public.tokens t
        join public.maps m on m.id = t.map_id
       where t.id = token_move_requests.token_id
         and t.map_id = token_move_requests.map_id
         and t.campaign_id = token_move_requests.campaign_id
         and t.owner_user_id = auth.uid()
         and not t.locked
         and t.grid_col = token_move_requests.from_col
         and t.grid_row = token_move_requests.from_row
         and m.require_move_approval
    )
    and public.token_cell_revealed(token_move_requests.map_id, token_move_requests.to_col, token_move_requests.to_row)
  );

create policy "dm resolves move requests" on public.token_move_requests for update to authenticated
  using (public.is_campaign_dm(campaign_id))
  with check (public.is_campaign_dm(campaign_id));

create policy "dm or requester deletes move requests" on public.token_move_requests for delete to authenticated
  using (
    public.is_campaign_dm(campaign_id)
    or (requested_by = auth.uid() and public.is_campaign_member(campaign_id))
  );

-- State machine: only a pending request changes, only to approved, declined or stale, nothing but
-- the status moves, an expired request cannot be approved, and who resolved it is recorded here
-- (not by the client).
create function public.token_move_requests_guard() returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  -- No status change: only the database owner can get here (clients may update the status column
  -- alone), e.g. maintenance. Nothing to guard.
  if new.status = old.status then
    return new;
  end if;
  if old.status <> 'pending' then
    raise exception 'move_request_not_pending';
  end if;
  if new.status not in ('approved', 'declined', 'stale') then
    raise exception 'move_request_bad_status';
  end if;
  if (to_jsonb(new) - 'status' - 'resolved_at' - 'resolved_by')
     is distinct from (to_jsonb(old) - 'status' - 'resolved_at' - 'resolved_by') then
    raise exception 'move_request_immutable';
  end if;
  if new.status = 'approved' and old.expires_at <= now() then
    raise exception 'move_request_expired';
  end if;
  -- 'approved' means the token is where the request says; nothing else may claim it.
  if new.status = 'approved' and not exists (
       select 1 from public.tokens t
        where t.id = old.token_id and t.map_id = old.map_id
          and t.grid_col = old.to_col and t.grid_row = old.to_row) then
    raise exception 'move_request_not_applied';
  end if;
  new.resolved_at := now();
  new.resolved_by := auth.uid();
  return new;
end;
$$;

create trigger token_move_requests_guard
  before update on public.token_move_requests
  for each row execute function public.token_move_requests_guard();

revoke all on function public.token_move_requests_guard() from public, anon, authenticated;

-- 4. Functions (SECURITY INVOKER: the policies above still apply) ---------------------------------
-- request_token_move: the player's path. Clear errors first, then the replace-and-insert in one
-- statement block. The INSERT policy re-checks everything, so the function adds no privilege.
create function public.request_token_move(p_token_id uuid, p_col int, p_row int)
returns public.token_move_requests
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_tok public.tokens;
  v_require boolean;
  v_req public.token_move_requests;
  v_attempt int;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  select * into v_tok from public.tokens where id = p_token_id;
  if not found then
    raise exception 'move_token_not_found' using errcode = 'P0002';
  end if;
  if v_tok.owner_user_id is distinct from v_uid then
    raise exception 'move_not_your_token' using errcode = '42501';
  end if;
  if v_tok.locked then
    raise exception 'move_token_locked';
  end if;
  select m.require_move_approval into v_require from public.maps m where m.id = v_tok.map_id;
  if v_require is null then
    -- the map is not readable by the caller (hidden scene): not the same as "approval is off"
    raise exception 'move_map_unavailable';
  end if;
  if not v_require then
    raise exception 'move_approval_not_required';
  end if;
  if p_col is null or p_row is null or p_col not between 0 and 999 or p_row not between 0 and 999 then
    raise exception 'move_out_of_range';
  end if;
  if p_col = v_tok.grid_col and p_row = v_tok.grid_row then
    raise exception 'move_same_cell';
  end if;
  if not public.token_cell_revealed(v_tok.map_id, p_col, p_row) then
    raise exception 'move_destination_hidden';
  end if;

  for v_attempt in 1..2 loop
    begin
      delete from public.token_move_requests where token_id = p_token_id and requested_by = v_uid;
      insert into public.token_move_requests (campaign_id, map_id, token_id, from_col, from_row, to_col, to_row)
      values (v_tok.campaign_id, v_tok.map_id, v_tok.id, v_tok.grid_col, v_tok.grid_row, p_col, p_row)
      returning * into v_req;
      return v_req;
    exception when unique_violation then
      -- a concurrent request for the same token won; the second attempt replaces it
      if v_attempt = 2 then
        raise exception 'move_request_conflict';
      end if;
    end;
  end loop;
  raise exception 'move_request_conflict';
end;
$$;

-- approve_token_move: the game master's path. One transaction: lock the request, move the token
-- only if it is still where the request started (compare and swap), mark it. A token that is no
-- longer on the origin cell (the GM moved it, it changed owner) turns the request stale.
create function public.approve_token_move(p_request_id uuid)
returns public.token_move_requests
language plpgsql
security invoker
set search_path = public
as $$
declare
  r public.token_move_requests;
  v_moved int;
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

  update public.tokens
     set grid_col = r.to_col, grid_row = r.to_row
   where id = r.token_id
     and map_id = r.map_id
     and owner_user_id = r.requested_by
     and not locked
     and grid_col = r.from_col
     and grid_row = r.from_row;
  get diagnostics v_moved = row_count;

  update public.token_move_requests
     set status = case when v_moved = 1 then 'approved' else 'stale' end
   where id = r.id
  returning * into r;
  return r;
end;
$$;

create function public.decline_token_move(p_request_id uuid)
returns public.token_move_requests
language plpgsql
security invoker
set search_path = public
as $$
declare
  r public.token_move_requests;
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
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
  update public.token_move_requests set status = 'declined' where id = r.id returning * into r;
  return r;
end;
$$;

revoke all on function public.request_token_move(uuid, int, int) from public, anon;
revoke all on function public.approve_token_move(uuid) from public, anon;
revoke all on function public.decline_token_move(uuid) from public, anon;
grant execute on function public.request_token_move(uuid, int, int) to authenticated;
grant execute on function public.approve_token_move(uuid) to authenticated;
grant execute on function public.decline_token_move(uuid) to authenticated;

-- 5. Turning approval off on a map drops its PENDING requests (they have nothing to wait for);
-- resolved rows stay until the token asks again, so the owner still receives the outcome. ------
create function public.maps_clear_move_requests() returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if old.require_move_approval and not new.require_move_approval then
    delete from public.token_move_requests where map_id = new.id and status = 'pending';
  end if;
  return new;
end;
$$;

create trigger maps_clear_move_requests
  after update of require_move_approval on public.maps
  for each row execute function public.maps_clear_move_requests();

revoke all on function public.maps_clear_move_requests() from public, anon, authenticated;

-- 5b. A token that changes owner, map or campaign drops its requests (they described another situation). ------
create function public.tokens_clear_move_requests() returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  delete from public.token_move_requests where token_id = new.id;
  return new;
end;
$$;

create trigger tokens_clear_move_requests
  after update of owner_user_id, map_id, campaign_id on public.tokens
  for each row
  when (old.owner_user_id is distinct from new.owner_user_id or old.map_id is distinct from new.map_id
        or old.campaign_id is distinct from new.campaign_id)
  execute function public.tokens_clear_move_requests();

revoke all on function public.tokens_clear_move_requests() from public, anon, authenticated;

-- 6. Realtime: INSERT and UPDATE reach only who the SELECT policy lets read the row. DELETE events
-- carry only the primary key (no position).
alter publication supabase_realtime add table public.token_move_requests;

commit;
