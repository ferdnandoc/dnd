-- Phase D: tokens under the fog of war are hidden from players at the database.
-- Until now the fog only hid tokens in the client, so `select * from tokens`
-- returned the position of every visible token, fogged or not.

-- SECURITY DEFINER so the check works whatever the caller may read on maps; it
-- reads only public.maps and returns only a boolean. It answers false for a
-- caller who is not a member of the map's campaign, so it cannot be used to probe
-- other campaigns. Uses the top-left cell of the token, like the client.
-- The cell match is exact (order matters, entries must be [col,row] pairs): jsonb
-- containment (@>) would ignore order and repeats, so [[1,2]] would reveal (2,1).
create or replace function public.token_cell_revealed(p_map_id uuid, p_col int, p_row int)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select not m.fog_enabled
            or jsonb_path_exists(
                 m.fog_revealed_cells,
                 'strict $[*] ? (@.size() == 2 && @[0] == $c && @[1] == $r)',
                 jsonb_build_object('c', p_col, 'r', p_row),
                 true)
       from public.maps m
      where m.id = p_map_id
        and public.is_campaign_member(m.campaign_id)),
    false);
$$;

revoke all on function public.token_cell_revealed(uuid, int, int) from public, anon;
grant execute on function public.token_cell_revealed(uuid, int, int) to authenticated;

-- Same rule as before (DM, token owner, or a member for a visible token), plus:
-- a member only sees a visible token whose cell is revealed. The DM and the
-- owner never lose a token, so their own token stays readable under fog.
drop policy "members can see visible campaign tokens" on public.tokens;

create policy "members can see revealed campaign tokens"
  on public.tokens for select
  to authenticated
  using (
    public.is_campaign_dm(campaign_id)
    or owner_user_id = auth.uid()
    or (
      visible_to_players
      and public.is_campaign_member(campaign_id)
      and public.token_cell_revealed(map_id, grid_col, grid_row)
    )
  );
