-- Safety kit of the table: lines, veils and the anonymous pause.
--
-- WHAT THIS MIGRATION DOES
--   campaigns.safety_lines, campaigns.safety_veils: what never appears in the game and what happens off screen.
--   One item per line. Everyone in the campaign reads them, only the game master writes them (the policies of
--   campaigns already say so).
--   campaigns.safety_paused_at: when the last pause was asked for, null while the game runs.
--   pause_game(campaign): any member pauses. Who asked is not stored and not returned, on purpose: do not add
--   an author column, a log line or a chat message here. Asking again while paused moves the time forward, so a
--   resume that was on its way does not swallow the second request.
--   Resuming is a plain update by the game master, conditional on the pause they were looking at.
--   campaigns is already in the realtime publication, so every screen hears about it.
--
-- ROLLBACK (a new migration, idempotent; loses the lines and veils):
--   drop function if exists public.pause_game(uuid);
--   alter table public.campaigns
--     drop column if exists safety_lines,
--     drop column if exists safety_veils,
--     drop column if exists safety_paused_at;

alter table public.campaigns
  add column safety_lines text not null default '' check (char_length(safety_lines) <= 4000),
  add column safety_veils text not null default '' check (char_length(safety_veils) <= 4000),
  add column safety_paused_at timestamptz;

create function public.pause_game(p_campaign_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_campaign_member(p_campaign_id) then
    raise exception 'only people in the campaign can pause the game' using errcode = '42501';
  end if;
  update public.campaigns set safety_paused_at = clock_timestamp() where id = p_campaign_id;
end;
$$;
revoke execute on function public.pause_game(uuid) from public, anon;
grant execute on function public.pause_game(uuid) to authenticated;
