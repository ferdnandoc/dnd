-- Compendium: packs (origin, license, visibility), the generic compendium_entries
-- table for the 24 non-typed categories, common columns on the three typed tables,
-- pack-based read rules and a search view.
-- Spec: docs/superpowers/specs/2026-12-01-compendio-completo-design.md (sections 4, 5, 9, 10).
--
-- Nothing is renamed or deleted: every existing monster, spell and item keeps its
-- slug and content, and stays readable to every signed-in member because the
-- existing rows go to public packs. Only the site admin writes.

-- 1. Search helpers ------------------------------------------------------------
create function public.unaccent_basic(p text) returns text
language sql immutable parallel safe set search_path = public as $$
  select translate(lower(coalesce(p, '')), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn')
$$;

create function public.compendium_search_vector(p_name text, p_name_pt text, p_tags text[], p_summary text)
returns tsvector language sql immutable parallel safe set search_path = public as $$
  select setweight(to_tsvector('simple', public.unaccent_basic(p_name)), 'A')
      || setweight(to_tsvector('simple', public.unaccent_basic(p_name_pt)), 'A')
      || setweight(to_tsvector('simple', public.unaccent_basic(array_to_string(coalesce(p_tags, '{}'), ' '))), 'B')
      || setweight(to_tsvector('simple', public.unaccent_basic(p_summary)), 'C')
$$;

-- 2. Packs ---------------------------------------------------------------------
create table public.compendium_packs (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 1 and 40),
  name text not null check (char_length(btrim(name)) between 1 and 120 and name = btrim(name)),
  edition text not null default '2024' check (edition in ('2024', '2014')),
  license text not null check (license in ('cc-by-4.0', 'own', 'personal-copy', 'other')),
  visibility text not null default 'private' check (visibility in ('public', 'campaigns', 'private')),
  attribution text not null default '' check (char_length(attribution) <= 1000),
  slug_prefix text not null default '' check (slug_prefix ~ '^([a-z0-9]+_)?$' and char_length(slug_prefix) <= 16),
  in_repo boolean not null default false,
  notes text not null default '' check (char_length(notes) <= 2000),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint compendium_packs_in_repo_license check (not in_repo or license in ('cc-by-4.0', 'own')),
  constraint compendium_packs_personal_not_public check (license not in ('personal-copy', 'other') or visibility <> 'public'),
  constraint compendium_packs_personal_prefix check (license not in ('personal-copy', 'other') or slug_prefix <> '')
);

create table public.compendium_pack_campaigns (
  pack_id uuid not null references public.compendium_packs(id) on delete cascade,
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  primary key (pack_id, campaign_id)
);
create index compendium_pack_campaigns_campaign_idx on public.compendium_pack_campaigns(campaign_id);

insert into public.compendium_packs (id, slug, name, edition, license, visibility, attribution, slug_prefix, in_repo) values
  ('5d2a0000-0000-4000-8000-000000000001', 'srd-5-2-1', 'System Reference Document 5.2.1', '2024', 'cc-by-4.0', 'public',
   'This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.',
   '', true),
  ('5d2a0000-0000-4000-8000-000000000002', 'homebrew', 'Homebrew', '2024', 'own', 'public', '', 'homebrew_', true);

-- The two fixed packs cannot be deleted or change id: the default of pack_id on the
-- typed tables points to homebrew and the importer depends on both.
create function public.compendium_packs_protect_fixed() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.id in ('5d2a0000-0000-4000-8000-000000000001', '5d2a0000-0000-4000-8000-000000000002')
     and (tg_op = 'DELETE' or new.id is distinct from old.id) then
    raise exception 'fixed compendium packs cannot be deleted or change id';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke execute on function public.compendium_packs_protect_fixed() from public, anon, authenticated;
create trigger compendium_packs_protect_fixed before update of id or delete on public.compendium_packs
  for each row execute function public.compendium_packs_protect_fixed();

-- 3. Which packs the caller may read ------------------------------------------------
create function public.compendium_readable_pack_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select p.id from public.compendium_packs p
   where public.is_site_admin()
      or p.visibility = 'public'
      or (p.visibility = 'campaigns' and exists (
            select 1 from public.compendium_pack_campaigns pc
              join public.campaign_members cm on cm.campaign_id = pc.campaign_id
             where pc.pack_id = p.id and cm.user_id = auth.uid()));
$$;
revoke all on function public.compendium_readable_pack_ids() from public, anon;
grant execute on function public.compendium_readable_pack_ids() to authenticated;

-- 4. Common columns on the three typed tables --------------------------------------------
-- monsters
alter table public.compendium_monsters
  add column pack_id uuid not null default '5d2a0000-0000-4000-8000-000000000002' references public.compendium_packs(id) on delete restrict,
  add column edition text not null default '2024' check (edition in ('2024', '2014')),
  add column name_pt text check (name_pt is null or char_length(btrim(name_pt)) between 1 and 120),
  add column summary text not null default '' check (char_length(summary) <= 500),
  add column tags text[] not null default '{}' check (cardinality(tags) <= 20),
  add column relations jsonb not null default '[]' check (jsonb_typeof(relations) = 'array'),
  add column schema_version int not null default 1 check (schema_version >= 1),
  add column search tsvector generated always as (public.compendium_search_vector(name, name_pt, tags, summary)) stored;
update public.compendium_monsters set pack_id = '5d2a0000-0000-4000-8000-000000000001' where source ilike 'SRD%';
alter table public.compendium_monsters add constraint compendium_monsters_slug_format
  check (slug ~ '^[a-z0-9]+([_-][a-z0-9]+)*$' and char_length(slug) <= 120) not valid;
alter table public.compendium_monsters validate constraint compendium_monsters_slug_format;
create index compendium_monsters_pack_idx on public.compendium_monsters(pack_id);
create index compendium_monsters_search_idx on public.compendium_monsters using gin (search);
drop policy "members can read monsters" on public.compendium_monsters;
create policy "members read readable packs" on public.compendium_monsters for select to authenticated
  using (pack_id in (select public.compendium_readable_pack_ids()));

-- spells
alter table public.compendium_spells
  add column pack_id uuid not null default '5d2a0000-0000-4000-8000-000000000002' references public.compendium_packs(id) on delete restrict,
  add column edition text not null default '2024' check (edition in ('2024', '2014')),
  add column name_pt text check (name_pt is null or char_length(btrim(name_pt)) between 1 and 120),
  add column summary text not null default '' check (char_length(summary) <= 500),
  add column tags text[] not null default '{}' check (cardinality(tags) <= 20),
  add column relations jsonb not null default '[]' check (jsonb_typeof(relations) = 'array'),
  add column schema_version int not null default 1 check (schema_version >= 1),
  add column search tsvector generated always as (public.compendium_search_vector(name, name_pt, tags, summary)) stored;
update public.compendium_spells set pack_id = '5d2a0000-0000-4000-8000-000000000001' where source ilike 'SRD%';
alter table public.compendium_spells add constraint compendium_spells_slug_format
  check (slug ~ '^[a-z0-9]+([_-][a-z0-9]+)*$' and char_length(slug) <= 120) not valid;
alter table public.compendium_spells validate constraint compendium_spells_slug_format;
create index compendium_spells_pack_idx on public.compendium_spells(pack_id);
create index compendium_spells_search_idx on public.compendium_spells using gin (search);
drop policy "members can read spells" on public.compendium_spells;
create policy "members read readable packs" on public.compendium_spells for select to authenticated
  using (pack_id in (select public.compendium_readable_pack_ids()));

-- items
alter table public.compendium_items
  add column pack_id uuid not null default '5d2a0000-0000-4000-8000-000000000002' references public.compendium_packs(id) on delete restrict,
  add column edition text not null default '2024' check (edition in ('2024', '2014')),
  add column name_pt text check (name_pt is null or char_length(btrim(name_pt)) between 1 and 120),
  add column summary text not null default '' check (char_length(summary) <= 500),
  add column tags text[] not null default '{}' check (cardinality(tags) <= 20),
  add column relations jsonb not null default '[]' check (jsonb_typeof(relations) = 'array'),
  add column schema_version int not null default 1 check (schema_version >= 1),
  add column search tsvector generated always as (public.compendium_search_vector(name, name_pt, tags, summary)) stored;
update public.compendium_items set pack_id = '5d2a0000-0000-4000-8000-000000000001' where source ilike 'SRD%';
alter table public.compendium_items add constraint compendium_items_slug_format
  check (slug ~ '^[a-z0-9]+([_-][a-z0-9]+)*$' and char_length(slug) <= 120) not valid;
alter table public.compendium_items validate constraint compendium_items_slug_format;
create index compendium_items_pack_idx on public.compendium_items(pack_id);
create index compendium_items_search_idx on public.compendium_items using gin (search);
drop policy "members can read items" on public.compendium_items;
create policy "members read readable packs" on public.compendium_items for select to authenticated
  using (pack_id in (select public.compendium_readable_pack_ids()));

-- 5. Generic entries (the 24 categories that have no typed table) -------------------------------
create table public.compendium_entries (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in (
    'class', 'subclass', 'background', 'species', 'feat', 'character-option', 'class-option', 'language',
    'condition', 'disease', 'action', 'object', 'trap', 'hazard', 'deity', 'cult', 'boon', 'gift',
    'deck', 'table', 'item-property', 'vehicle', 'bastion-facility', 'psionic')),
  slug text not null check (slug ~ '^[a-z0-9]+([_-][a-z0-9]+)*$' and char_length(slug) <= 120),
  name text not null check (char_length(btrim(name)) between 1 and 120 and name = btrim(name)),
  name_pt text check (name_pt is null or char_length(btrim(name_pt)) between 1 and 120),
  edition text not null default '2024' check (edition in ('2024', '2014')),
  pack_id uuid not null references public.compendium_packs(id) on delete restrict,
  source text not null default '' check (char_length(source) <= 200),
  summary text not null default '' check (char_length(summary) <= 500),
  description_md text not null default '' check (char_length(description_md) <= 100000),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  relations jsonb not null default '[]' check (jsonb_typeof(relations) = 'array' and jsonb_array_length(relations) <= 100),
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object'),
  schema_version int not null default 1 check (schema_version >= 1),
  subtype text check (subtype is null or subtype ~ '^[a-z0-9-]{1,40}$'),
  parent_slug text check (parent_slug is null or (parent_slug ~ '^[a-z0-9]+([_-][a-z0-9]+)*$' and char_length(parent_slug) <= 120)),
  level int check (level is null or level between 0 and 30),
  rarity text check (rarity is null or rarity in ('common', 'uncommon', 'rare', 'very-rare', 'legendary', 'artifact')),
  search tsvector generated always as (public.compendium_search_vector(name, name_pt, tags, summary)) stored,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (category, slug)
);
create index compendium_entries_name_idx on public.compendium_entries(category, name);
create index compendium_entries_subtype_idx on public.compendium_entries(category, subtype);
create index compendium_entries_level_idx on public.compendium_entries(category, level);
create index compendium_entries_parent_idx on public.compendium_entries(category, parent_slug);
create index compendium_entries_pack_idx on public.compendium_entries(pack_id);
create index compendium_entries_tags_idx on public.compendium_entries using gin (tags);
create index compendium_entries_data_idx on public.compendium_entries using gin (data jsonb_path_ops);
create index compendium_entries_search_idx on public.compendium_entries using gin (search);

alter table public.compendium_entries enable row level security;
create policy "members read readable packs" on public.compendium_entries for select to authenticated
  using (pack_id in (select public.compendium_readable_pack_ids()));
create policy "site admin manages entries" on public.compendium_entries for all to authenticated
  using (public.is_site_admin()) with check (public.is_site_admin());

-- 6. RLS of the packs ------------------------------------------------------------------------------
alter table public.compendium_packs enable row level security;
alter table public.compendium_pack_campaigns enable row level security;
create policy "members read readable packs" on public.compendium_packs for select to authenticated
  using (id in (select public.compendium_readable_pack_ids()));
create policy "site admin manages packs" on public.compendium_packs for all to authenticated
  using (public.is_site_admin()) with check (public.is_site_admin());
create policy "dm reads own campaign pack links" on public.compendium_pack_campaigns for select to authenticated
  using (public.is_site_admin() or public.is_campaign_dm(campaign_id));
create policy "site admin manages pack links" on public.compendium_pack_campaigns for all to authenticated
  using (public.is_site_admin()) with check (public.is_site_admin());

-- 7. Grants (RLS decides) -----------------------------------------------------------------------------
revoke all on table public.compendium_packs, public.compendium_pack_campaigns, public.compendium_entries from anon, authenticated;
grant select, insert, update, delete on public.compendium_packs, public.compendium_pack_campaigns, public.compendium_entries to authenticated;

-- 8. One search view over the four tables (RLS of each table applies to the caller) ------------------------
create view public.compendium_index with (security_invoker = true) as
  select 'monster'::text as kind, slug, name, name_pt, edition, pack_id, summary, tags, null::text as subtype,
         null::int as level, search from public.compendium_monsters
  union all select 'spell', slug, name, name_pt, edition, pack_id, summary, tags, school, level, search from public.compendium_spells
  union all select 'item', slug, name, name_pt, edition, pack_id, summary, tags, category, null, search from public.compendium_items
  union all select category, slug, name, name_pt, edition, pack_id, summary, tags, subtype, level, search from public.compendium_entries;
revoke all on public.compendium_index from anon;
grant select on public.compendium_index to authenticated;
