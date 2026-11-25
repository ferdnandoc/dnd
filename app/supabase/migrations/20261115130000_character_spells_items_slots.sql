-- Smart sheet 2B: spells, items and spell slots per character, an AC
-- adjustment, and atomic spell slot functions.

-- characters.armor_class_adjust ------------------------------------------------
alter table public.characters
  add column armor_class_adjust int not null default 0,
  add constraint characters_armor_class_adjust_range
    check (armor_class_adjust between -20 and 20);

-- character_spells -------------------------------------------------------------
create table public.character_spells (
  id           uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters(id) on delete cascade,
  spell_slug   text not null,
  prepared     boolean not null default true,
  roll_config  jsonb not null default '{}',
  created_at   timestamptz not null default now(),
  constraint character_spells_spell_slug_length
    check (char_length(spell_slug) between 1 and 120),
  constraint character_spells_roll_config_is_object
    check (jsonb_typeof(roll_config) = 'object'),
  constraint character_spells_character_spell_unique
    unique (character_id, spell_slug)
);

-- character_items --------------------------------------------------------------
create table public.character_items (
  id           uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters(id) on delete cascade,
  item_slug    text,
  custom_name  text,
  custom_notes text not null default '',
  quantity     int not null default 1,
  equipped     boolean not null default false,
  attuned      boolean not null default false,
  proficient   boolean not null default true,
  bonus        int not null default 0,
  created_at   timestamptz not null default now(),
  constraint character_items_item_slug_length
    check (item_slug is null or char_length(item_slug) between 1 and 120),
  constraint character_items_custom_notes_length
    check (char_length(custom_notes) <= 2000),
  constraint character_items_quantity_range
    check (quantity between 1 and 9999),
  constraint character_items_bonus_range
    check (bonus between 0 and 10),
  constraint character_items_slug_or_name
    check (item_slug is not null
           or (custom_name is not null and char_length(btrim(custom_name)) between 1 and 80))
);

create index character_items_character_id_idx
  on public.character_items (character_id);

-- character_spell_slots --------------------------------------------------------
create table public.character_spell_slots (
  character_id uuid not null references public.characters(id) on delete cascade,
  level        int not null,
  max          int not null default 0,
  used         int not null default 0,
  primary key (character_id, level),
  constraint character_spell_slots_level_range check (level between 1 and 9),
  constraint character_spell_slots_max_range check (max between 0 and 9),
  constraint character_spell_slots_used_non_negative check (used >= 0),
  constraint character_spell_slots_used_within_max check (used <= max)
);

-- Privileges and row level security -------------------------------------------
revoke all on table public.character_spells, public.character_items, public.character_spell_slots
  from anon, authenticated;
grant select, insert, update, delete
  on table public.character_spells, public.character_items, public.character_spell_slots
  to authenticated;

alter table public.character_spells enable row level security;
alter table public.character_items enable row level security;
alter table public.character_spell_slots enable row level security;

-- Same predicate as the sheet itself: the owner or the campaign DM. The subquery
-- on characters runs under that table's own RLS for the invoking role.
create policy "owner or dm can manage character spells"
  on public.character_spells for all
  to authenticated
  using (exists (
    select 1 from public.characters c
    where c.id = character_spells.character_id
      and (c.owner_user_id = auth.uid() or public.is_campaign_dm(c.campaign_id))))
  with check (exists (
    select 1 from public.characters c
    where c.id = character_spells.character_id
      and (c.owner_user_id = auth.uid() or public.is_campaign_dm(c.campaign_id))));

create policy "owner or dm can manage character items"
  on public.character_items for all
  to authenticated
  using (exists (
    select 1 from public.characters c
    where c.id = character_items.character_id
      and (c.owner_user_id = auth.uid() or public.is_campaign_dm(c.campaign_id))))
  with check (exists (
    select 1 from public.characters c
    where c.id = character_items.character_id
      and (c.owner_user_id = auth.uid() or public.is_campaign_dm(c.campaign_id))));

create policy "owner or dm can manage character spell slots"
  on public.character_spell_slots for all
  to authenticated
  using (exists (
    select 1 from public.characters c
    where c.id = character_spell_slots.character_id
      and (c.owner_user_id = auth.uid() or public.is_campaign_dm(c.campaign_id))))
  with check (exists (
    select 1 from public.characters c
    where c.id = character_spell_slots.character_id
      and (c.owner_user_id = auth.uid() or public.is_campaign_dm(c.campaign_id))));

-- character_id is immutable ------------------------------------------------------
create or replace function public.character_child_id_immutable()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.character_id is distinct from old.character_id then
    raise exception 'character_id cannot be changed';
  end if;
  return new;
end;
$$;

create trigger character_spells_character_id_immutable
  before update of character_id on public.character_spells
  for each row execute function public.character_child_id_immutable();

create trigger character_items_character_id_immutable
  before update of character_id on public.character_items
  for each row execute function public.character_child_id_immutable();

create trigger character_spell_slots_character_id_immutable
  before update of character_id on public.character_spell_slots
  for each row execute function public.character_child_id_immutable();

-- Atomic spell slot functions ---------------------------------------------------
-- SECURITY INVOKER: the table policy still decides which rows the caller sees.
create or replace function public.spend_spell_slot(p_character_id uuid, p_level int)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  update public.character_spell_slots
     set used = used + 1
   where character_id = p_character_id
     and level = p_level
     and used < max;
  if not found then
    raise exception 'no spell slot available';
  end if;
end;
$$;

-- One atomic upsert: used is clamped against the stored value, never a client copy.
create or replace function public.set_spell_slot_max(p_character_id uuid, p_level int, p_max int)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if p_level is null or p_level < 1 or p_level > 9 then
    raise exception 'spell slot level must be between 1 and 9';
  end if;
  if p_max is null or p_max < 0 or p_max > 9 then
    raise exception 'spell slot max must be between 0 and 9';
  end if;
  insert into public.character_spell_slots as s (character_id, level, max, used)
  values (p_character_id, p_level, p_max, 0)
  on conflict (character_id, level) do update
    set max = excluded.max,
        used = least(s.used, excluded.max);
end;
$$;

create or replace function public.restore_spell_slots(p_character_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  update public.character_spell_slots
     set used = 0
   where character_id = p_character_id
     and used > 0;
end;
$$;

revoke all on function public.spend_spell_slot(uuid, int) from public, anon;
revoke all on function public.restore_spell_slots(uuid) from public, anon;
revoke all on function public.set_spell_slot_max(uuid, int, int) from public, anon;
grant execute on function public.spend_spell_slot(uuid, int) to authenticated;
grant execute on function public.restore_spell_slots(uuid) to authenticated;
grant execute on function public.set_spell_slot_max(uuid, int, int) to authenticated;

-- Realtime ---------------------------------------------------------------------
alter publication supabase_realtime add table
  public.character_spells, public.character_items, public.character_spell_slots;
