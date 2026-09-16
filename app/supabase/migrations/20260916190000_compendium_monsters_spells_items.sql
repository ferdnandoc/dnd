-- Structured compendium: monsters, spells and items, bulk-imported by the
-- site admin from the Admin panel. This is separate from
-- `compendium_sources` (raw Markdown documents the admin uploads/edits by
-- hand): these three tables hold the *parsed* entities the rest of the app
-- actually queries (monster stat blocks for the initiative tracker, spell
-- lists, item sheets) - see `db/schema.sql` at the repo root for the fuller
-- relational design this is a scoped-down mirror of.
--
-- Site-wide, not campaign-scoped: every authenticated member can read it
-- (it's reference material every table needs), only the site admin can
-- write it - same `is_site_admin()` gate already used for
-- `compendium_sources`.

create table public.compendium_monsters (
  id                       uuid primary key default gen_random_uuid(),
  slug                     text not null unique,
  name                     text not null,
  size                     text not null default 'medium'
                             check (size in ('tiny', 'small', 'medium', 'large', 'huge', 'gargantuan')),
  creature_type            text,
  creature_subtype         text,
  alignment                text,
  armor_class              int,
  armor_detail             text,
  hit_points               int,
  hit_dice                 text,
  speed                    jsonb not null default '{}',      -- {walk,fly,swim,climb,burrow,hover}
  str_score int, dex_score int, con_score int,
  int_score int, wis_score int, cha_score int,
  saving_throws            jsonb not null default '{}',      -- {str: 5, ...} only proficient saves
  skills                   jsonb not null default '{}',      -- {perception: 8, ...}
  damage_vulnerabilities   text[] not null default '{}',
  damage_resistances       text[] not null default '{}',
  damage_immunities        text[] not null default '{}',
  condition_immunities     text[] not null default '{}',
  senses                   jsonb not null default '{}',      -- {darkvision: 60, passive_perception: 14, ...}
  languages                text,
  challenge_rating         text,                              -- "1/4", "10" - kept as text for fractions
  challenge_rating_decimal numeric,                           -- 0.25, 10 - for range queries/sorting
  xp                       int,
  proficiency_bonus        int,
  traits                   jsonb not null default '[]',       -- [{name, desc}, ...]
  actions                  jsonb not null default '[]',
  bonus_actions            jsonb not null default '[]',
  reactions                jsonb not null default '[]',
  legendary_actions        jsonb not null default '[]',
  description              text,
  source                   text not null default 'homebrew',  -- "SRD 5.2 (CC-BY-4.0)", "homebrew", ...
  data                     jsonb not null default '{}',       -- full bulk-import payload, for fields not modeled above
  created_by               uuid references public.profiles(id),
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);

create index compendium_monsters_cr_idx on public.compendium_monsters(challenge_rating_decimal);
create index compendium_monsters_type_idx on public.compendium_monsters(creature_type);
create index compendium_monsters_name_idx on public.compendium_monsters using gin (to_tsvector('portuguese', name));

create table public.compendium_spells (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique,
  name           text not null,
  level          int not null default 0,   -- 0 = cantrip
  school         text,
  casting_time   text,
  range_text     text,
  ritual         boolean not null default false,
  verbal         boolean not null default false,
  somatic        boolean not null default false,
  material       boolean not null default false,
  material_note  text,
  concentration  boolean not null default false,
  duration       text,
  classes        text[] not null default '{}',
  damage_types   text[] not null default '{}',
  description    text,
  higher_levels  text,
  source         text not null default 'homebrew',
  data           jsonb not null default '{}',
  created_by     uuid references public.profiles(id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index compendium_spells_level_idx on public.compendium_spells(level);
create index compendium_spells_school_idx on public.compendium_spells(school);
create index compendium_spells_name_idx on public.compendium_spells using gin (to_tsvector('portuguese', name));

create table public.compendium_items (
  id                   uuid primary key default gen_random_uuid(),
  slug                 text not null unique,
  name                 text not null,
  category             text,              -- "weapon", "armor", "adventuring-gear", "tool", ...
  rarity               text,              -- null for mundane gear
  cost_gp              numeric,
  weight_lb            numeric,
  requires_attunement  boolean not null default false,
  description          text,
  weapon_detail        jsonb,             -- damage dice/type/properties, when category = weapon
  armor_detail         jsonb,             -- AC base/dex cap/stealth disadvantage/str req, when category = armor
  source               text not null default 'homebrew',
  data                 jsonb not null default '{}',
  created_by           uuid references public.profiles(id),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create index compendium_items_category_idx on public.compendium_items(category);
create index compendium_items_name_idx on public.compendium_items using gin (to_tsvector('portuguese', name));

alter table public.compendium_monsters enable row level security;
alter table public.compendium_spells enable row level security;
alter table public.compendium_items enable row level security;

create policy "members can read monsters" on public.compendium_monsters for select to authenticated using (true);
create policy "site admin manages monsters" on public.compendium_monsters for all to authenticated
  using (public.is_site_admin()) with check (public.is_site_admin());

create policy "members can read spells" on public.compendium_spells for select to authenticated using (true);
create policy "site admin manages spells" on public.compendium_spells for all to authenticated
  using (public.is_site_admin()) with check (public.is_site_admin());

create policy "members can read items" on public.compendium_items for select to authenticated using (true);
create policy "site admin manages items" on public.compendium_items for all to authenticated
  using (public.is_site_admin()) with check (public.is_site_admin());
