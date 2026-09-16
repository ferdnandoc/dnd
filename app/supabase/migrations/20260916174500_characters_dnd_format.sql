-- The DM can now create a character before it has a player (owner_user_id
-- null = "unassigned", visible only to the DM via the existing RLS policies,
-- which already gate on is_campaign_dm(...) regardless of owner).
alter table public.characters alter column owner_user_id drop not null;

alter table public.characters
  add column hit_points_temp         int not null default 0,
  add column hit_dice                text not null default '',
  add column death_save_successes    int not null default 0 check (death_save_successes between 0 and 3),
  add column death_save_failures     int not null default 0 check (death_save_failures between 0 and 3),
  add column initiative_bonus        int not null default 0,
  add column saving_throw_proficiencies jsonb not null default '[]',  -- e.g. ["str","con"]
  add column skill_proficiencies     jsonb not null default '{}',     -- e.g. {"perception":"proficient","stealth":"expertise"}
  add column proficiencies_languages text not null default '',
  add column personality_traits      text not null default '',
  add column ideals                  text not null default '',
  add column bonds                   text not null default '',
  add column flaws                   text not null default '',
  add column equipment               text not null default '',
  add column attacks                 jsonb not null default '[]',    -- [{name, bonus, damage}]
  add column spellcasting_ability    text,
  add column spell_save_dc           int,
  add column spell_attack_bonus      int,
  add column spells                  text not null default '';

alter table public.characters rename column notes to features_traits;
