-- Smart sheet, delivery 2A: additive changes to public.characters.
-- Nothing is dropped; policies and privileges are untouched. The old
-- proficiency_bonus, spell_save_dc and spell_attack_bonus columns stay for now.

alter table public.characters
  add column proficiency_bonus_adjust int not null default 0,
  add column spell_save_dc_adjust     int not null default 0,
  add column spell_attack_adjust      int not null default 0,
  add column roll_adjustments         jsonb not null default '{}';

alter table public.characters
  add constraint characters_proficiency_bonus_adjust_range
    check (proficiency_bonus_adjust between -20 and 20),
  add constraint characters_spell_save_dc_adjust_range
    check (spell_save_dc_adjust between -20 and 20),
  add constraint characters_spell_attack_adjust_range
    check (spell_attack_adjust between -20 and 20),
  add constraint characters_roll_adjustments_is_object
    check (jsonb_typeof(roll_adjustments) = 'object'),
  add constraint characters_initiative_bonus_range
    check (initiative_bonus between -20 and 20),
  add constraint characters_level_range
    check (level between 1 and 20),
  add constraint characters_spellcasting_ability_valid
    check (spellcasting_ability is null
           or spellcasting_ability in ('str', 'dex', 'con', 'int', 'wis', 'cha')),
  add constraint characters_attacks_is_array
    check (jsonb_typeof(attacks) = 'array');

alter publication supabase_realtime add table public.characters;
