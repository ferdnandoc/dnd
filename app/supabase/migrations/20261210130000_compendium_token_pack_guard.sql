-- A token may only carry a monster whose pack the token's campaign can read.
-- add_encounter_monsters and open_encounter are SECURITY INVOKER and respect the
-- per-user RLS on compendium_monsters. The read rule is per USER and this guard is
-- per CAMPAIGN: a GM of two campaigns (or the site admin) reads a pack linked only to
-- campaign A and could put its monster on the map of campaign C. One trigger on
-- tokens closes that case for every path (the monster builder, the token form, any
-- future function).
-- Spec: docs/superpowers/specs/2026-12-01-compendio-completo-design.md (10.2).

create function public.compendium_pack_visible_in_campaign(p_pack_id uuid, p_campaign_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.compendium_packs p where p.id = p_pack_id and (
    p.visibility = 'public'
    or (p.visibility = 'campaigns' and exists (select 1 from public.compendium_pack_campaigns pc
          where pc.pack_id = p.id and pc.campaign_id = p_campaign_id))))
$$;
revoke all on function public.compendium_pack_visible_in_campaign(uuid, uuid) from public, anon, authenticated;

create function public.tokens_monster_pack_visible() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_pack uuid;
begin
  if new.monster_slug is null then return new; end if;
  if tg_op = 'UPDATE' and new.monster_slug is not distinct from old.monster_slug
     and new.campaign_id is not distinct from old.campaign_id then return new; end if;
  select pack_id into v_pack from public.compendium_monsters where slug = new.monster_slug;
  if v_pack is null then return new; end if; -- unknown slug: behaves as today
  if not public.compendium_pack_visible_in_campaign(v_pack, new.campaign_id) then
    raise exception 'monster not available in this campaign';
  end if;
  return new;
end;
$$;
revoke execute on function public.tokens_monster_pack_visible() from public, anon, authenticated;

create trigger tokens_monster_pack_visible before insert or update of monster_slug, campaign_id on public.tokens
  for each row execute function public.tokens_monster_pack_visible();
