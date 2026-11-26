# SRD 5.2 (CC-BY-4.0) compendium — data ready to import

`monsters.json`, `spells.json`, and `items.json` are the **full catalog** of
the SRD 5.2 (2024/"5.5e", CC-BY-4.0 license, via [open5e.com](https://open5e.com))
already in the format the `/admin/compendium` panel accepts for bulk insert
(one JSON array per file, each item mapping directly to the columns of
`compendium_monsters` / `compendium_spells` / `compendium_items`).

- `monsters.json` — 331 monsters
- `spells.json` — 339 spells
- `items.json` - 333 items (weapons, armor, general equipment)

The live database (`dnd-vtt`) already ships with a broad preloaded subset
(120 monsters, 100 spells, and, once the dedupe migration
`20261115120000_compendium_items_dedupe.sql` is applied, all 333 items) covering a good range of
CR/level/school. To fill in the rest, open `/admin/compendium` as the site
admin, paste the contents of one of these files (or pick the file directly
via the upload field) into the matching section, and import — the operation
is an upsert by `slug`, so running it again doesn't duplicate anything.
