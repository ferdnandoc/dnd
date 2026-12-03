-- Concentration: the name of the spell the character is concentrating on (null when none).
alter table public.characters
  add column if not exists concentrating_on text check (concentrating_on is null or char_length(concentrating_on) <= 80);
