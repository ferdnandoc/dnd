-- A removed player cannot add themselves back (security audit D3).
--
-- WHAT THIS MIGRATION DOES
--   public.campaign_removals keeps who was removed from a campaign. A trigger fills it when a player's
--   row leaves campaign_members, and the join policy refuses whoever is listed. The game master readmits
--   someone by deleting the row (there is no screen for it yet).
--
-- ROLLBACK (run as postgres):
--   drop policy "invited users can join a campaign as player" on public.campaign_members;
--   create policy "invited users can join a campaign as player" on public.campaign_members for insert
--     to authenticated with check (user_id = auth.uid() and role = 'player' and public.has_site_invite());
--   drop trigger campaign_members_record_removal on public.campaign_members;
--   drop function public.record_campaign_removal();
--   drop function public.was_removed_from_campaign(uuid);
--   drop table public.campaign_removals;

begin;

create table public.campaign_removals (
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  removed_at timestamptz not null default now(),
  primary key (campaign_id, user_id)
);
alter table public.campaign_removals enable row level security;
revoke all on table public.campaign_removals from anon, authenticated;
grant select, delete on table public.campaign_removals to authenticated;

create policy "dm reads removals" on public.campaign_removals for select to authenticated
  using (public.is_campaign_dm(campaign_id));
create policy "dm readmits" on public.campaign_removals for delete to authenticated
  using (public.is_campaign_dm(campaign_id));

create function public.record_campaign_removal() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.role = 'player' then
    -- When the campaign or the profile itself is being deleted there is nothing to remember.
    insert into public.campaign_removals (campaign_id, user_id)
    select old.campaign_id, old.user_id
     where exists (select 1 from public.campaigns c where c.id = old.campaign_id)
       and exists (select 1 from public.profiles p where p.id = old.user_id)
    on conflict (campaign_id, user_id) do update set removed_at = now();
  end if;
  return old;
end;
$$;
revoke all on function public.record_campaign_removal() from public, anon, authenticated;
create trigger campaign_members_record_removal
  after delete on public.campaign_members
  for each row execute function public.record_campaign_removal();

-- Only answers about the caller.
create function public.was_removed_from_campaign(p_campaign_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.campaign_removals r
                  where r.campaign_id = p_campaign_id and r.user_id = auth.uid());
$$;
revoke all on function public.was_removed_from_campaign(uuid) from public, anon;
grant execute on function public.was_removed_from_campaign(uuid) to authenticated;

drop policy "invited users can join a campaign as player" on public.campaign_members;
create policy "invited users can join a campaign as player"
  on public.campaign_members for insert to authenticated
  with check (
    user_id = auth.uid() and role = 'player' and public.has_site_invite()
    and not public.was_removed_from_campaign(campaign_id)
  );

commit;
