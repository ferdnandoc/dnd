-- Trigger functions must only run as triggers, never via a direct RPC call.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.handle_new_campaign() from public, anon, authenticated;

-- Membership-check helpers are only meant to back RLS policies for signed-in users.
revoke execute on function public.is_campaign_member(uuid) from public, anon;
revoke execute on function public.is_campaign_dm(uuid) from public, anon;
grant execute on function public.is_campaign_member(uuid) to authenticated;
grant execute on function public.is_campaign_dm(uuid) to authenticated;
