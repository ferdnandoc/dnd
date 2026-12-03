-- One compendium for everything that is uploaded. A pack can now be readable by every game
-- master ('dms'), next to 'public', 'campaigns' (chosen campaigns) and 'private' (site admin only).
-- A game master is anyone who is the 'dm' of at least one campaign. Players and anyone without an
-- invite still read nothing of a 'dms' pack. The check that keeps personal copies out of 'public'
-- is untouched: a personal copy may be 'dms' but never 'public'.
-- The ruleset (SRD, 5e, 5.5e) is not a column: it is derived from the pack's license and edition
-- (see rulesetOf in app/src/lib/compendium/kinds.ts).

alter table public.compendium_packs drop constraint compendium_packs_visibility_check;
alter table public.compendium_packs add constraint compendium_packs_visibility_check
  check (visibility in ('public', 'dms', 'campaigns', 'private'));

create or replace function public.compendium_readable_pack_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select p.id from public.compendium_packs p
   where public.has_site_invite()
     and (public.is_site_admin()
      or p.visibility = 'public'
      or (p.visibility = 'dms' and exists (
            select 1 from public.campaign_members cm
             where cm.user_id = auth.uid() and cm.role = 'dm'))
      or (p.visibility = 'campaigns' and exists (
            select 1 from public.compendium_pack_campaigns pc
              join public.campaign_members cm on cm.campaign_id = pc.campaign_id
             where pc.pack_id = p.id and cm.user_id = auth.uid())));
$$;

-- A token may carry a monster of a 'dms' pack: only a game master can pick it (the read rule
-- above), so the campaign check has nothing more to add for these packs.
create or replace function public.compendium_pack_visible_in_campaign(p_pack_id uuid, p_campaign_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.compendium_packs p where p.id = p_pack_id and (
    p.visibility in ('public', 'dms')
    or (p.visibility = 'campaigns' and exists (select 1 from public.compendium_pack_campaigns pc
          where pc.pack_id = p.id and pc.campaign_id = p_campaign_id))))
$$;
