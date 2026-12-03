-- Personal character library: standalone sheets that belong to a user, not to a campaign.
-- Design: docs/character-library-design.md.
--
-- Purely additive. No existing table, policy, trigger or function is changed.
--   * public.library_characters  - one row per sheet, owner only (RLS), items/spells/slots as jsonb.
--   * public.import_library_character(library_id, campaign_id) - copies a sheet into a campaign.
--     SECURITY INVOKER: every insert runs under the caller's own RLS (the existing policies of
--     characters, character_items, character_spells and character_spell_slots decide).
--   * Write-time validation: size caps on every jsonb column and IMMUTABLE validators
--     (library_skills_valid, library_items_valid, library_spells_valid, library_slots_valid) used in
--     CHECK constraints, mirroring the limits of the child tables, so a bad element can never make the
--     import fail halfway or write rows the campaign tables would refuse.
--   * updated_at is kept by a BEFORE UPDATE trigger.
--
-- Accepted decisions: importing the same library sheet twice creates two independent copies (the
-- import is a copy with no link and characters is not changed to remember its origin). There is no
-- cap on the number of library sheets per owner (possible future improvement).
--
-- Rollback (run as postgres):
--   drop function public.import_library_character(uuid, uuid);
--   drop table public.library_characters;  -- also drops the trigger and the constraints
--   drop function public.library_characters_touch();
--   drop function public.library_slots_valid(jsonb);
--   drop function public.library_spells_valid(jsonb);
--   drop function public.library_items_valid(jsonb);
--   drop function public.library_skills_valid(jsonb);

-- 0. Validators (IMMUTABLE, never raise on odd input) -----------------------------------------
-- The check constraint runs with the role of whoever writes, so authenticated and service_role
-- need EXECUTE. Elements are walked with plpgsql so that nothing is cast before its type is known.
create function public.library_skills_valid(p jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare
  e record;
begin
  if jsonb_typeof(p) is distinct from 'object' then return false; end if;
  for e in select key, value from jsonb_each(p) loop
    if e.key not in ('acrobatics','animal_handling','arcana','athletics','deception','history','insight',
                     'intimidation','investigation','medicine','nature','perception','performance',
                     'persuasion','religion','sleight_of_hand','stealth','survival') then
      return false;
    end if;
    if jsonb_typeof(e.value) is distinct from 'string' or (e.value #>> '{}') not in ('proficient', 'expertise') then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

-- Items: [{item_slug|custom_name, custom_notes, quantity, equipped, attuned, proficient, bonus}]
-- Same limits as public.character_items: slug 1..120, name 1..80 (needed when there is no slug),
-- notes up to 2000, quantity 1..9999, bonus 0..10.
create function public.library_items_valid(p jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare
  e jsonb;
  v jsonb;
  k text;
  has_slug boolean;
begin
  if jsonb_typeof(p) is distinct from 'array' then return false; end if;
  for e in select value from jsonb_array_elements(p) loop
    if jsonb_typeof(e) is distinct from 'object' then return false; end if;

    v := e -> 'item_slug';
    has_slug := v is not null and jsonb_typeof(v) <> 'null';
    if has_slug and (jsonb_typeof(v) <> 'string' or char_length(v #>> '{}') not between 1 and 120) then return false; end if;

    v := e -> 'custom_name';
    if v is not null and jsonb_typeof(v) <> 'null' then
      if jsonb_typeof(v) <> 'string' or char_length(v #>> '{}') > 80 then return false; end if;
      if not has_slug and char_length(btrim(v #>> '{}')) < 1 then return false; end if;
    elsif not has_slug then
      return false;
    end if;

    v := e -> 'custom_notes';
    if v is not null and jsonb_typeof(v) <> 'null'
       and (jsonb_typeof(v) <> 'string' or char_length(v #>> '{}') > 2000) then return false; end if;

    v := e -> 'quantity';
    if v is not null and jsonb_typeof(v) <> 'null' then
      if jsonb_typeof(v) <> 'number' or (v #>> '{}')::numeric <> trunc((v #>> '{}')::numeric)
         or (v #>> '{}')::numeric not between 1 and 9999 then return false; end if;
    end if;

    v := e -> 'bonus';
    if v is not null and jsonb_typeof(v) <> 'null' then
      if jsonb_typeof(v) <> 'number' or (v #>> '{}')::numeric <> trunc((v #>> '{}')::numeric)
         or (v #>> '{}')::numeric not between 0 and 10 then return false; end if;
    end if;

    foreach k in array array['equipped', 'attuned', 'proficient'] loop
      v := e -> k;
      if v is not null and jsonb_typeof(v) not in ('null', 'boolean') then return false; end if;
    end loop;
  end loop;
  return true;
end;
$$;

-- Spells: [{spell_slug, prepared}], spell_slug 1..120 and unique inside the array.
create function public.library_spells_valid(p jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare
  e jsonb;
  v jsonb;
  seen text[] := '{}';
  slug text;
begin
  if jsonb_typeof(p) is distinct from 'array' then return false; end if;
  for e in select value from jsonb_array_elements(p) loop
    if jsonb_typeof(e) is distinct from 'object' then return false; end if;
    v := e -> 'spell_slug';
    if v is null or jsonb_typeof(v) <> 'string' or char_length(v #>> '{}') not between 1 and 120 then return false; end if;
    slug := v #>> '{}';
    if slug = any (seen) then return false; end if;
    seen := seen || slug;
    v := e -> 'prepared';
    if v is not null and jsonb_typeof(v) not in ('null', 'boolean') then return false; end if;
  end loop;
  return true;
end;
$$;

-- Slots: [{level, max}], level 1..9 (unique), max 0..9.
create function public.library_slots_valid(p jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare
  e jsonb;
  v jsonb;
  seen numeric[] := '{}';
  lvl numeric;
begin
  if jsonb_typeof(p) is distinct from 'array' then return false; end if;
  for e in select value from jsonb_array_elements(p) loop
    if jsonb_typeof(e) is distinct from 'object' then return false; end if;
    v := e -> 'level';
    if v is null or jsonb_typeof(v) <> 'number' then return false; end if;
    lvl := (v #>> '{}')::numeric;
    if lvl <> trunc(lvl) or lvl not between 1 and 9 or lvl = any (seen) then return false; end if;
    seen := seen || lvl;
    v := e -> 'max';
    if v is null or jsonb_typeof(v) <> 'number' then return false; end if;
    if (v #>> '{}')::numeric <> trunc((v #>> '{}')::numeric) or (v #>> '{}')::numeric not between 0 and 9 then return false; end if;
  end loop;
  return true;
end;
$$;

revoke all on function public.library_skills_valid(jsonb) from public, anon;
revoke all on function public.library_items_valid(jsonb) from public, anon;
revoke all on function public.library_spells_valid(jsonb) from public, anon;
revoke all on function public.library_slots_valid(jsonb) from public, anon;
grant execute on function public.library_skills_valid(jsonb) to authenticated, service_role;
grant execute on function public.library_items_valid(jsonb) to authenticated, service_role;
grant execute on function public.library_spells_valid(jsonb) to authenticated, service_role;
grant execute on function public.library_slots_valid(jsonb) to authenticated, service_role;

-- 1. Table -----------------------------------------------------------------------------
create table public.library_characters (
  id                         uuid primary key default gen_random_uuid(),
  owner_user_id              uuid not null references public.profiles(id) on delete cascade,
  name                       text not null,
  race                       text,
  class                      text,
  background                 text,
  alignment                  text,
  level                      int  not null default 1,
  str_score                  int  not null default 10,
  dex_score                  int  not null default 10,
  con_score                  int  not null default 10,
  int_score                  int  not null default 10,
  wis_score                  int  not null default 10,
  cha_score                  int  not null default 10,
  hit_points_max             int  not null default 0,
  speed                      int  not null default 30,
  hit_dice                   text not null default '',
  saving_throw_proficiencies jsonb not null default '[]',
  skill_proficiencies        jsonb not null default '{}',
  proficiencies_languages    text not null default '',
  personality_traits         text not null default '',
  ideals                     text not null default '',
  bonds                      text not null default '',
  flaws                      text not null default '',
  equipment                  text not null default '',
  features_traits            text not null default '',
  spellcasting_ability       text,
  -- [{item_slug|custom_name, custom_notes, quantity, equipped, attuned, proficient, bonus}]
  items                      jsonb not null default '[]',
  -- [{spell_slug, prepared}]
  spells                     jsonb not null default '[]',
  -- [{level, max}]
  spell_slots                jsonb not null default '[]',
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now(),
  constraint library_characters_name_length check (char_length(btrim(name)) between 1 and 80),
  constraint library_characters_text_lengths check (
    char_length(coalesce(race, '')) <= 120 and char_length(coalesce(class, '')) <= 120
    and char_length(coalesce(background, '')) <= 120 and char_length(coalesce(alignment, '')) <= 120
    and char_length(hit_dice) <= 40
    and char_length(proficiencies_languages) <= 5000 and char_length(personality_traits) <= 5000
    and char_length(ideals) <= 5000 and char_length(bonds) <= 5000 and char_length(flaws) <= 5000
    and char_length(equipment) <= 5000 and char_length(features_traits) <= 20000),
  constraint library_characters_level_range check (level between 1 and 20),
  constraint library_characters_scores_range check (
    str_score between 1 and 30 and dex_score between 1 and 30 and con_score between 1 and 30
    and int_score between 1 and 30 and wis_score between 1 and 30 and cha_score between 1 and 30),
  constraint library_characters_hp_range check (hit_points_max between 0 and 9999),
  constraint library_characters_speed_range check (speed between 0 and 500),
  constraint library_characters_saves_valid check (
    jsonb_typeof(saving_throw_proficiencies) = 'array' and jsonb_array_length(saving_throw_proficiencies) <= 6
    and saving_throw_proficiencies <@ '["str","dex","con","int","wis","cha"]'::jsonb),
  constraint library_characters_skills_valid check (
    public.library_skills_valid(skill_proficiencies) and octet_length(skill_proficiencies::text) <= 4096),
  constraint library_characters_spellcasting_ability_valid check (
    spellcasting_ability is null or spellcasting_ability in ('str', 'dex', 'con', 'int', 'wis', 'cha')),
  constraint library_characters_items_valid check (
    jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 100
    and octet_length(items::text) <= 65536 and public.library_items_valid(items)),
  constraint library_characters_spells_valid check (
    jsonb_typeof(spells) = 'array' and jsonb_array_length(spells) <= 150
    and octet_length(spells::text) <= 16384 and public.library_spells_valid(spells)),
  constraint library_characters_spell_slots_valid check (
    jsonb_typeof(spell_slots) = 'array' and jsonb_array_length(spell_slots) <= 9
    and octet_length(spell_slots::text) <= 2048 and public.library_slots_valid(spell_slots))
);

create index library_characters_owner_idx on public.library_characters (owner_user_id, created_at desc);

-- 2. Privileges and row level security ----------------------------------------------------
revoke all on table public.library_characters from anon, authenticated;
grant select, insert, update, delete on table public.library_characters to authenticated;

alter table public.library_characters enable row level security;

-- Only the owner, and only while the site invite is valid. Nobody else (not even a game master
-- or a site admin through the API) reads or writes a library sheet; only the copy that the owner
-- imports into a campaign is visible there.
create policy "owner reads own library characters"
  on public.library_characters for select
  to authenticated
  using (owner_user_id = auth.uid() and (select public.has_site_invite()));

create policy "owner creates own library characters"
  on public.library_characters for insert
  to authenticated
  with check (owner_user_id = auth.uid() and (select public.has_site_invite()));

create policy "owner updates own library characters"
  on public.library_characters for update
  to authenticated
  using (owner_user_id = auth.uid() and (select public.has_site_invite()))
  with check (owner_user_id = auth.uid() and (select public.has_site_invite()));

create policy "owner deletes own library characters"
  on public.library_characters for delete
  to authenticated
  using (owner_user_id = auth.uid() and (select public.has_site_invite()));

-- updated_at is maintained by the database, not by the client.
create function public.library_characters_touch() returns trigger
language plpgsql security invoker set search_path = pg_catalog, public as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.library_characters_touch() from public, anon;

create trigger library_characters_touch_updated_at
  before update on public.library_characters
  for each row execute function public.library_characters_touch();

-- 3. Import into a campaign (a copy, no live link) -------------------------------------------
-- SECURITY INVOKER on purpose: the caller must pass the existing INSERT policy of public.characters
-- (game master of the campaign, or a member who owns the new sheet). Not a member: the insert is
-- refused by RLS and nothing is written. The whole function is one transaction. Calling it twice
-- creates two independent copies (accepted: it is a copy, with no link back to the library).
create or replace function public.import_library_character(p_library_id uuid, p_campaign_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_lib public.library_characters;
  v_id uuid := gen_random_uuid();
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  -- Runs under the caller's RLS: only the owner finds the row.
  select * into v_lib from public.library_characters
   where id = p_library_id and owner_user_id = v_uid;
  if not found then
    raise exception 'library character not found' using errcode = 'P0002';
  end if;

  insert into public.characters (
    id, campaign_id, owner_user_id, created_by, name, race, class, background, alignment, level,
    str_score, dex_score, con_score, int_score, wis_score, cha_score,
    hit_points_max, hit_points_current, speed, hit_dice,
    saving_throw_proficiencies, skill_proficiencies, proficiencies_languages,
    personality_traits, ideals, bonds, flaws, equipment, features_traits, spellcasting_ability)
  values (
    v_id, p_campaign_id, v_uid, v_uid, v_lib.name, v_lib.race, v_lib.class, v_lib.background, v_lib.alignment, v_lib.level,
    v_lib.str_score, v_lib.dex_score, v_lib.con_score, v_lib.int_score, v_lib.wis_score, v_lib.cha_score,
    v_lib.hit_points_max, v_lib.hit_points_max, v_lib.speed, v_lib.hit_dice,
    v_lib.saving_throw_proficiencies, v_lib.skill_proficiencies, v_lib.proficiencies_languages,
    v_lib.personality_traits, v_lib.ideals, v_lib.bonds, v_lib.flaws, v_lib.equipment, v_lib.features_traits,
    v_lib.spellcasting_ability);

  insert into public.character_items
    (character_id, item_slug, custom_name, custom_notes, quantity, equipped, attuned, proficient, bonus)
  select v_id, x.item_slug, x.custom_name, coalesce(x.custom_notes, ''), coalesce(x.quantity, 1),
         coalesce(x.equipped, false), coalesce(x.attuned, false), coalesce(x.proficient, true), coalesce(x.bonus, 0)
    from jsonb_to_recordset(v_lib.items) as x(
      item_slug text, custom_name text, custom_notes text, quantity int,
      equipped boolean, attuned boolean, proficient boolean, bonus int);

  insert into public.character_spells (character_id, spell_slug, prepared)
  select v_id, x.spell_slug, coalesce(x.prepared, true)
    from jsonb_to_recordset(v_lib.spells) as x(spell_slug text, prepared boolean);

  insert into public.character_spell_slots (character_id, level, max, used)
  select v_id, x.level, x.max, 0
    from jsonb_to_recordset(v_lib.spell_slots) as x(level int, max int);

  return v_id;
end;
$$;

revoke all on function public.import_library_character(uuid, uuid) from public, anon;
grant execute on function public.import_library_character(uuid, uuid) to authenticated;
