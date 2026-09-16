-- D&D 5e/5.5e size categories -> token grid footprint (1 cell = 5 ft square,
-- per the core rulebook's "Size Categories" space table, unchanged between
-- 2014 and 2024 rules): Tiny = half a cell, Small/Medium = 1 cell,
-- Large = 2x2, Huge = 3x3, Gargantuan = 4x4 (or more, DM's call - 4 is the
-- floor). `size_cells` becomes numeric so Tiny's 0.5 is representable, and
-- an optional `creature_size` column drives it automatically via trigger so
-- the rule is enforced for every token, not just ones created through the
-- one form that happens to know about it.

alter table public.tokens
  alter column size_cells type numeric(3, 1) using size_cells::numeric(3, 1),
  alter column size_cells set default 1,
  add column creature_size text
    check (creature_size is null or creature_size in ('tiny', 'small', 'medium', 'large', 'huge', 'gargantuan')),
  add constraint tokens_size_cells_positive check (size_cells > 0);

create or replace function public.token_cells_for_size(p_size text)
returns numeric
language sql
immutable
as $$
  select case p_size
    when 'tiny' then 0.5
    when 'small' then 1
    when 'medium' then 1
    when 'large' then 2
    when 'huge' then 3
    when 'gargantuan' then 4
    else 1
  end;
$$;

create or replace function public.tokens_set_size_from_creature_size()
returns trigger
language plpgsql
as $$
begin
  if new.creature_size is not null then
    new.size_cells := public.token_cells_for_size(new.creature_size);
  end if;
  return new;
end;
$$;

create trigger tokens_size_from_creature_size
  before insert or update of creature_size on public.tokens
  for each row execute function public.tokens_set_size_from_creature_size();
