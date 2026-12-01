-- Compendium search indexes (phase F).
-- The three GIN indexes on to_tsvector('portuguese', name) were never used: the app
-- searches the generated `search` column (simple config, GIN, added in phase B) and
-- the old expression did not match it. Replace them with b-tree indexes on `name`,
-- which serve the order by name of the paged lists.
-- Spec: docs/superpowers/specs/2026-12-01-compendio-completo-design.md (section 9).

drop index if exists public.compendium_monsters_name_idx;
drop index if exists public.compendium_spells_name_idx;
drop index if exists public.compendium_items_name_idx;

create index compendium_monsters_name_idx on public.compendium_monsters (name);
create index compendium_spells_name_idx on public.compendium_spells (name);
create index compendium_items_name_idx on public.compendium_items (name);
