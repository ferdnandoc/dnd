-- Authorization for broadcast and presence channels (security audit D9).
--
-- WHAT THIS MIGRATION DOES
--   The app now opens these topics as private channels; Realtime checks them against the policies below:
--     board-live:<map>, board-events:<map>, map-overlays-<map>: whoever can read the map;
--     journal-live:<campaign>: members of the campaign.
--
-- Deploy order: this migration first, the app after. A private channel is refused without the policies.
--
-- ROLLBACK (run as postgres):
--   drop policy "members receive campaign broadcasts" on realtime.messages;
--   drop policy "members send campaign broadcasts" on realtime.messages;
--   drop function public.can_use_realtime_topic(text);

begin;

-- SECURITY INVOKER: the maps policy of the caller decides which maps count.
create function public.can_use_realtime_topic(p_topic text) returns boolean
language sql stable security invoker set search_path = public as $$
  select case
    when p_topic like 'journal-live:%' then exists (
      select 1 from public.campaigns c
       where c.id::text = substr(p_topic, length('journal-live:') + 1) and public.is_campaign_member(c.id))
    else exists (
      select 1 from public.maps m
       where p_topic in ('board-live:' || m.id::text, 'board-events:' || m.id::text, 'map-overlays-' || m.id::text)
         and public.is_campaign_member(m.campaign_id))
  end;
$$;
revoke all on function public.can_use_realtime_topic(text) from public, anon;
grant execute on function public.can_use_realtime_topic(text) to authenticated;

-- The test database of CI starts without the realtime service.
do $do$
begin
  if to_regclass('realtime.messages') is not null then
    execute $p$create policy "members receive campaign broadcasts" on realtime.messages for select to authenticated
      using (extension in ('broadcast', 'presence') and public.can_use_realtime_topic((select realtime.topic())))$p$;
    execute $p$create policy "members send campaign broadcasts" on realtime.messages for insert to authenticated
      with check (extension in ('broadcast', 'presence') and public.can_use_realtime_topic((select realtime.topic())))$p$;
  end if;
end;
$do$;

commit;
