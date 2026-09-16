-- =============================================================================
-- VTT D&D - Database Schema (PostgreSQL + JSONB)
-- =============================================================================
-- Design: hybrid relational/document model.
--
--   rules_entities   is a single generic table that holds EVERY compendium
--                     entity (monster, spell, feat, item, class, race,
--                     background, condition...) produced by the parser/
--                     scraper pipeline. Its `data` JSONB column is the
--                     source-of-truth payload (exactly the shape the parser
--                     emits), so new entity types or new rule fields never
--                     require a migration.
--
--   monsters/spells/  are thin, strongly-typed "projections" of the fields
--   classes/items...  the app actually queries/filters/joins on a lot
--                     (challenge rating, spell level, item cost...). They
--                     share their primary key with rules_entities (1:1) and
--                     are (re)populated by the loader every time an entity
--                     is imported or re-imported. If a table doesn't have a
--                     column you need, read it from rules_entities.data
--                     instead of migrating - that's the whole point of the
--                     JSONB side.
--
--   character_*       join tables are what connects a player's character
--                     sheet to compendium entities (a spell they know, an
--                     item in their pack, the class they leveled in...).
--                     They never copy rule text - they reference
--                     rules_entities(id) and store only the character-
--                     specific state (prepared?, equipped?, level in this
--                     class...). This is what keeps "my fireball" and "the
--                     compendium's Fireball" in sync when the compendium is
--                     re-imported after an errata.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid()

-- -----------------------------------------------------------------------------
-- Accounts & campaigns
-- -----------------------------------------------------------------------------

CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL UNIQUE,
  display_name  text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE campaigns (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  dm_user_id  uuid NOT NULL REFERENCES users(id),
  settings    jsonb NOT NULL DEFAULT '{}',   -- grid type, dark-mode prefs, house rules...
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE campaign_members (
  campaign_id  uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role         text NOT NULL DEFAULT 'player' CHECK (role IN ('dm', 'player', 'spectator')),
  PRIMARY KEY (campaign_id, user_id)
);

-- -----------------------------------------------------------------------------
-- Compendium ingestion: where entities came from
-- -----------------------------------------------------------------------------

CREATE TABLE compendium_sources (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name         text NOT NULL,                                   -- "SRD 5.2", "Casa das regras - Livro do Jogador"
  kind         text NOT NULL CHECK (kind IN ('markdown_book', 'web_scrape', 'manual')),
  license      text,                                             -- "CC-BY-4.0", "proprietary - owned copy", ...
  origin_url   text,                                             -- book file path or scraped URL
  version      text,                                             -- book edition / scrape timestamp tag
  imported_at  timestamptz NOT NULL DEFAULT now()
);

-- Generic entity table: one row per compendium entity of any type.
CREATE TABLE rules_entities (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id    uuid NOT NULL REFERENCES compendium_sources(id),
  entity_type  text NOT NULL CHECK (entity_type IN
                 ('monster', 'spell', 'feat', 'item', 'class', 'subclass',
                  'race', 'background', 'condition', 'rule')),
  slug         text NOT NULL,                                   -- "fireball", "goblin" - stable id across re-imports
  name         text NOT NULL,
  data         jsonb NOT NULL,                                  -- full parser/scraper output for this entity
  search_text  tsvector GENERATED ALWAYS AS (to_tsvector('portuguese', name)) STORED,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_id, entity_type, slug)
);

CREATE INDEX rules_entities_type_idx ON rules_entities(entity_type);
CREATE INDEX rules_entities_data_gin_idx ON rules_entities USING gin (data);
CREATE INDEX rules_entities_search_idx ON rules_entities USING gin (search_text);

-- -----------------------------------------------------------------------------
-- Typed projections (one row per rules_entities row of the matching type)
-- -----------------------------------------------------------------------------

CREATE TABLE monsters (
  entity_id           uuid PRIMARY KEY REFERENCES rules_entities(id) ON DELETE CASCADE,
  size                text,
  creature_type       text,
  alignment           text,
  armor_class         int,
  hit_points_average  int,
  hit_dice            text,
  speed_walk          int,
  speed_fly           int,
  speed_swim          int,
  speed_climb         int,
  speed_burrow        int,
  str_score           int, dex_score int, con_score int,
  int_score           int, wis_score int, cha_score int,
  challenge_rating    text,          -- "1/4", "3", "20" - kept as text to preserve fractions
  challenge_rating_decimal numeric,  -- 0.25, 3, 20 - for range queries/sorting
  xp                  int,
  proficiency_bonus   int
);

CREATE INDEX monsters_cr_idx ON monsters(challenge_rating_decimal);
CREATE INDEX monsters_type_idx ON monsters(creature_type);

CREATE TABLE spells (
  entity_id     uuid PRIMARY KEY REFERENCES rules_entities(id) ON DELETE CASCADE,
  level         int NOT NULL,        -- 0 = cantrip
  school        text,
  casting_time  text,
  range         text,
  duration      text,
  verbal        boolean NOT NULL DEFAULT false,
  somatic       boolean NOT NULL DEFAULT false,
  material_note text,
  concentration boolean NOT NULL DEFAULT false,
  ritual        boolean NOT NULL DEFAULT false
);

CREATE INDEX spells_level_idx ON spells(level);
CREATE INDEX spells_school_idx ON spells(school);

CREATE TABLE classes (
  entity_id             uuid PRIMARY KEY REFERENCES rules_entities(id) ON DELETE CASCADE,
  hit_die               text,        -- "d8"
  primary_ability       text,
  spellcasting_ability  text
);

CREATE TABLE races (
  entity_id  uuid PRIMARY KEY REFERENCES rules_entities(id) ON DELETE CASCADE,
  size       text,
  speed      int
);

CREATE TABLE items (
  entity_id     uuid PRIMARY KEY REFERENCES rules_entities(id) ON DELETE CASCADE,
  item_type     text,                -- "weapon", "armor", "gear", "magic_item"
  cost_gp       numeric,
  weight_lb     numeric,
  damage_dice   text,
  damage_type   text,
  armor_class_bonus int,
  requires_attunement boolean NOT NULL DEFAULT false
);

-- -----------------------------------------------------------------------------
-- Character sheets
-- -----------------------------------------------------------------------------

CREATE TABLE characters (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id    uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  owner_user_id  uuid NOT NULL REFERENCES users(id),
  name           text NOT NULL,
  race_entity_id       uuid REFERENCES rules_entities(id),
  background_entity_id uuid REFERENCES rules_entities(id),
  str_score int NOT NULL DEFAULT 10, dex_score int NOT NULL DEFAULT 10, con_score int NOT NULL DEFAULT 10,
  int_score int NOT NULL DEFAULT 10, wis_score int NOT NULL DEFAULT 10, cha_score int NOT NULL DEFAULT 10,
  hit_points_max      int NOT NULL DEFAULT 0,
  hit_points_current   int NOT NULL DEFAULT 0,
  armor_class_override int,          -- manual override; computed AC is derived, not stored, when null
  sheet_extra          jsonb NOT NULL DEFAULT '{}',  -- freeform: personality, appearance, notes...
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

-- A character can multiclass: one row per class taken.
CREATE TABLE character_classes (
  character_id    uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  class_entity_id uuid NOT NULL REFERENCES rules_entities(id),
  subclass_entity_id uuid REFERENCES rules_entities(id),
  level           int NOT NULL CHECK (level BETWEEN 1 AND 20),
  PRIMARY KEY (character_id, class_entity_id)
);

CREATE TABLE character_feats (
  character_id  uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  feat_entity_id uuid NOT NULL REFERENCES rules_entities(id),
  PRIMARY KEY (character_id, feat_entity_id)
);

CREATE TABLE character_spells (
  character_id    uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  spell_entity_id uuid NOT NULL REFERENCES rules_entities(id),
  prepared        boolean NOT NULL DEFAULT false,
  always_prepared boolean NOT NULL DEFAULT false,     -- domain/race-granted spells
  source           text,                              -- "class:wizard", "race:high-elf", "item:staff-of-fire"
  PRIMARY KEY (character_id, spell_entity_id)
);

CREATE TABLE character_inventory (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  character_id   uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  item_entity_id uuid NOT NULL REFERENCES rules_entities(id),
  quantity       int NOT NULL DEFAULT 1,
  equipped       boolean NOT NULL DEFAULT false,
  attuned        boolean NOT NULL DEFAULT false
);

CREATE INDEX character_inventory_character_idx ON character_inventory(character_id);

-- -----------------------------------------------------------------------------
-- Combat & initiative tracker
-- -----------------------------------------------------------------------------

CREATE TABLE encounters (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id  uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  name         text NOT NULL,
  round        int NOT NULL DEFAULT 1,
  active_combatant_id uuid,          -- FK added below (circular), see ALTER TABLE
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE encounter_combatants (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  encounter_id     uuid NOT NULL REFERENCES encounters(id) ON DELETE CASCADE,
  character_id     uuid REFERENCES characters(id),         -- null for NPCs/monsters
  monster_entity_id uuid REFERENCES rules_entities(id),    -- null for player characters
  display_name     text NOT NULL,
  initiative        int NOT NULL,
  hit_points_max    int NOT NULL,
  hit_points_current int NOT NULL,
  conditions        jsonb NOT NULL DEFAULT '[]',           -- ["Poisoned", "Prone"]
  is_npc            boolean NOT NULL DEFAULT true,
  CHECK (character_id IS NOT NULL OR monster_entity_id IS NOT NULL)
);

ALTER TABLE encounters
  ADD CONSTRAINT encounters_active_combatant_fk
  FOREIGN KEY (active_combatant_id) REFERENCES encounter_combatants(id) ON DELETE SET NULL;

CREATE INDEX encounter_combatants_encounter_idx ON encounter_combatants(encounter_id);

-- -----------------------------------------------------------------------------
-- Chat, rolls & campaign journal
-- -----------------------------------------------------------------------------

CREATE TABLE dice_rolls (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id   uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  user_id       uuid NOT NULL REFERENCES users(id),
  character_id  uuid REFERENCES characters(id),
  expression    text NOT NULL,       -- "1d20+5"
  result        jsonb NOT NULL,      -- { total: 18, rolls: [13], modifier: 5 }
  context        text,               -- "Ataque com Cimitarra", "Teste de Furtividade"
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX dice_rolls_campaign_idx ON dice_rolls(campaign_id, created_at DESC);

CREATE TABLE journal_entries (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id  uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  title        text NOT NULL,
  body_markdown text NOT NULL,
  created_by   uuid NOT NULL REFERENCES users(id),
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- Dynamic links from journal prose to compendium entities, e.g. "[[Fireball]]".
CREATE TABLE journal_entry_links (
  journal_entry_id uuid NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
  rules_entity_id   uuid NOT NULL REFERENCES rules_entities(id),
  PRIMARY KEY (journal_entry_id, rules_entity_id)
);
