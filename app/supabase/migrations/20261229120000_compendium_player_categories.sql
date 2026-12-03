-- Compendium: players read the character-sheet categories of 'dms' packs, and monsters, traps,
-- hazards and objects become game-master only. Policy and function changes only: no table, column,
-- data or grant of an existing object changes.
-- Spec: docs/superpowers/specs/2026-12-03-compendio-categorias-jogador-design.md
-- Audit: docs/superpowers/specs/2026-12-03-auditoria-spoilers-compendio.md (sections 2.1, 3.2).
--
-- Before: a pack with visibility 'dms' (a personal copy of the books) was readable only by game
-- masters, so a player saw no species, class, background, feat or spell in the character creator
-- when the books were loaded as 'dms'. The public packs (SRD, homebrew) and the campaign packs were
-- readable by everyone, monsters and traps included.
--
-- After (no filter by book, pack or source: the rule is by visibility and category only):
--   * Anyone with a site invite who belongs to at least one campaign (any role) reads, in packs
--     'dms', the rows of these entry categories: species, class, subclass, background, feat,
--     class-option, character-option, language, condition, action, item-property; and every spell
--     (compendium_spells); and the 'dms' pack row itself (the creator needs the pack's name and
--     edition to build its lists).
--   * Still game master only in a 'dms' pack: monsters, items, disease, deity, gift, cult, boon,
--     bastion-facility, deck, vehicle, table, psionic, trap, hazard, object, and any category added later.
--   * compendium_monsters, and the entries of category trap, hazard and object, are read only by a
--     game master (the 'dm' of at least one campaign) or the site admin, whatever the pack
--     visibility (public, campaigns or dms). This is audit proposal 3.2, nothing wider.
--   * Not changed: packs 'private' (site admin only) and 'campaigns' (members of the linked
--     campaigns); items, deities and the other categories in 'public' and 'campaigns' packs; every
--     write policy (site admin only); the anon role (still no grant); compendium_readable_pack_ids();
--     the token pack guard.
--   * compendium_index (security_invoker view) inherits all of this.
-- Known residual (same as the audit): the rule is per user, not per campaign. The 'dm' of campaign A
-- who plays in campaign B keeps reading monsters and 'dms' packs in B too.
--
-- New helper functions are SECURITY INVOKER: they read campaign_members (a member sees their own row
-- through "members can see the roster") and compendium_packs (the policy below is row-local for 'dms',
-- so the function cannot recurse). No new SECURITY DEFINER function. The two pure category functions
-- have no SET clause on purpose, so the planner can inline them into the policies.
--
-- Rollback: this file is a NEW migration (never edit an applied one). To undo it, add a new migration
-- with the statements below. They restore the policies of 20261210120000_compendium_packs_entries.sql.
-- WARNING: after the rollback, tests/compendium_entries.test.sql and tests/compendium_dm_visibility.test.sql
-- (which were edited with this change: players no longer read monsters, and the 'dms' fixture uses a
-- deity) must be reverted too, or they fail.
--   drop policy "members read player packs" on public.compendium_packs;
--   create policy "members read readable packs" on public.compendium_packs for select to authenticated
--     using (id in (select public.compendium_readable_pack_ids()));
--   drop policy "game masters read readable packs" on public.compendium_monsters;
--   create policy "members read readable packs" on public.compendium_monsters for select to authenticated
--     using (pack_id in (select public.compendium_readable_pack_ids()));
--   drop policy "members read player spells" on public.compendium_spells;
--   create policy "members read readable packs" on public.compendium_spells for select to authenticated
--     using (pack_id in (select public.compendium_readable_pack_ids()));
--   drop policy "members read player categories" on public.compendium_entries;
--   create policy "members read readable packs" on public.compendium_entries for select to authenticated
--     using (pack_id in (select public.compendium_readable_pack_ids()));
--   drop function public.compendium_player_pack_ids();
--   drop function public.compendium_is_campaign_member();
--   drop function public.compendium_is_game_master();
--   drop function public.compendium_dm_only_category(text);
--   drop function public.compendium_player_category(text);

-- 1. Category lists (pure) ----------------------------------------------------------------------
-- Keep these in step with PLAYER_ENTRY_CATEGORIES and DM_ONLY_KINDS in app/src/lib/compendium/kinds.ts
-- (a vitest test compares them). 'spell' is not here: spells live in compendium_spells, which has its
-- own policy.
create function public.compendium_player_category(p_category text) returns boolean
language sql immutable parallel safe as $$
  select p_category in ('species', 'class', 'subclass', 'background', 'feat', 'class-option', 'character-option',
                        'language', 'condition', 'action', 'item-property')
$$;

create function public.compendium_dm_only_category(p_category text) returns boolean
language sql immutable parallel safe as $$
  select p_category in ('trap', 'hazard', 'object')
$$;

-- 2. Who is asking --------------------------------------------------------------------------------
-- A game master: the site admin, or the 'dm' of at least one campaign. Needs a site invite, like the
-- rest of the compendium.
create function public.compendium_is_game_master() returns boolean
language sql stable security invoker set search_path = public as $$
  select public.has_site_invite()
     and (public.is_site_admin()
          or exists (select 1 from public.campaign_members cm where cm.user_id = auth.uid() and cm.role = 'dm'))
$$;

-- A campaign member of any role (player or game master).
create function public.compendium_is_campaign_member() returns boolean
language sql stable security invoker set search_path = public as $$
  select public.has_site_invite()
     and exists (select 1 from public.campaign_members cm where cm.user_id = auth.uid())
$$;

-- The 'dms' packs a campaign member may read the character-sheet categories of. Empty for anyone
-- who is not an invited campaign member. Runs as the caller: compendium_packs RLS applies and its
-- 'dms' clause below depends on the row alone.
create function public.compendium_player_pack_ids() returns setof uuid
language sql stable security invoker set search_path = public as $$
  select p.id from public.compendium_packs p
   where p.visibility = 'dms' and public.compendium_is_campaign_member()
$$;

revoke all on function public.compendium_player_category(text), public.compendium_dm_only_category(text),
  public.compendium_is_game_master(), public.compendium_is_campaign_member(), public.compendium_player_pack_ids()
  from public, anon;
grant execute on function public.compendium_player_category(text), public.compendium_dm_only_category(text),
  public.compendium_is_game_master(), public.compendium_is_campaign_member(), public.compendium_player_pack_ids()
  to authenticated;

-- 3. Policies -------------------------------------------------------------------------------------
-- Packs: a 'dms' pack row is readable by any invited campaign member (its name and edition, and also
-- license, attribution and notes: see the design, risk R3).
drop policy "members read readable packs" on public.compendium_packs;
create policy "members read player packs" on public.compendium_packs for select to authenticated
  using (id in (select public.compendium_readable_pack_ids())
         or (visibility = 'dms' and (select public.compendium_is_campaign_member())));

-- Monsters: game masters only, in every readable pack.
drop policy "members read readable packs" on public.compendium_monsters;
create policy "game masters read readable packs" on public.compendium_monsters for select to authenticated
  using (pack_id in (select public.compendium_readable_pack_ids())
         and (select public.compendium_is_game_master()));

-- Spells: readable packs, plus the 'dms' packs for every campaign member.
drop policy "members read readable packs" on public.compendium_spells;
create policy "members read player spells" on public.compendium_spells for select to authenticated
  using (pack_id in (select public.compendium_readable_pack_ids())
         or pack_id in (select public.compendium_player_pack_ids()));

-- Entries: readable packs, except traps, hazards and objects which only a game master reads; plus the
-- character-sheet categories of the 'dms' packs for every campaign member.
drop policy "members read readable packs" on public.compendium_entries;
create policy "members read player categories" on public.compendium_entries for select to authenticated
  using ((pack_id in (select public.compendium_readable_pack_ids())
          and (not public.compendium_dm_only_category(category) or (select public.compendium_is_game_master())))
         or (public.compendium_player_category(category)
             and pack_id in (select public.compendium_player_pack_ids())));
