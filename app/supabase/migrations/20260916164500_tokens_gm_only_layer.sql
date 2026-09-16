alter table public.tokens add column visible_to_players boolean not null default true;

-- Replace the old "every member sees every token" policy: a hidden token
-- (visible_to_players = false) is only visible to the DM, or to the token's
-- own owner if it happens to have one.
drop policy "members can see campaign tokens" on public.tokens;

create policy "members can see visible campaign tokens"
  on public.tokens for select
  to authenticated
  using (
    public.is_campaign_dm(campaign_id)
    or owner_user_id = auth.uid()
    or (visible_to_players and public.is_campaign_member(campaign_id))
  );
