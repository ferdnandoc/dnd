-- Concentration of monsters and NPCs in combat (Phase 2, item 2: spell automation).
-- Player characters already keep the spell they concentrate on on the sheet (characters.concentrating_on);
-- a combatant that is a monster or NPC has no sheet, so the name lives on its combatant row.
-- Area targeting and the save of each target need no database change: they reuse combat_declare_spell
-- once per target. NOT applied to production. Additive: one nullable column.
--
-- Rollback:
--   alter table public.encounter_combatants drop column concentrating_on;

alter table public.encounter_combatants
  add column concentrating_on text
    check (concentrating_on is null or char_length(concentrating_on) between 1 and 80);

comment on column public.encounter_combatants.concentrating_on is
  'Name of the spell a monster or NPC combatant concentrates on. Players keep it on the sheet instead. Written by the GM only (existing RLS).';
