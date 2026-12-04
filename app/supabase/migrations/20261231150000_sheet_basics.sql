-- Sheet basics: heroic inspiration, active conditions and resistances/defenses on the character.
-- The existing "owner or dm can update a character" policy covers the new columns (no column guards).
alter table public.characters
  add column if not exists heroic_inspiration boolean not null default false,
  add column if not exists defenses text not null default '' check (char_length(defenses) <= 500),
  add column if not exists conditions text[] not null default '{}'
    check (conditions <@ array[
      'blinded', 'charmed', 'deafened', 'frightened', 'grappled', 'incapacitated', 'invisible',
      'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious'
    ]::text[]);
