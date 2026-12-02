-- Vision, phase F1a: additive columns only (no policy, no trigger, no SECURITY DEFINER).
--   * characters.senses and tokens.senses: jsonb with up to five keys (darkvision, blindsight,
--     tremorsense, truesight, devils_sight), integer feet from 0 to 1000.
--   * maps.ambient_light ('bright' | 'dim' | 'dark') and maps.vision_mode ('manual' | 'dynamic').
--   * senses_is_valid(jsonb): used by the check constraints; never raises on odd input.
--   * senses_from_monster(jsonb): keeps only the five keys with integer values from 1 to 1000.
-- Existing maps become 'bright' + 'manual', so nothing changes for them. Copying senses from the
-- sheet or the compendium to the token is the next migration (20261220121000_vision_senses_sync).
--
-- ROLLBACK (a new migration <ts>_revert_vision_senses_columns.sql; revert the sync migration first):
--   alter table public.maps
--     drop column if exists vision_mode,
--     drop column if exists ambient_light;
--   alter table public.tokens drop column if exists senses;
--   alter table public.characters drop column if exists senses;
--   drop function if exists public.senses_from_monster(jsonb);
--   drop function if exists public.senses_is_valid(jsonb);
-- Rolling back loses the senses typed on sheets (they can be typed again).

-- Both CASEs are required: SQL does not guarantee the order of AND/OR, so jsonb_each must never see a
-- non object, and casting "60" (a string) to
-- numeric would raise instead of returning false.
create function public.senses_is_valid(p jsonb) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(
    jsonb_typeof(p) = 'object'
    and not exists (
      select 1 from jsonb_each(case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end) e
      where e.key not in ('darkvision','blindsight','tremorsense','truesight','devils_sight')
         or case when jsonb_typeof(e.value) = 'number'
                 then (e.value::text)::numeric <> trunc((e.value::text)::numeric)
                      or (e.value::text)::numeric not between 0 and 1000
                 else true end
    ), false);
$$;
-- The check constraint runs with the role of whoever writes, so authenticated and service_role need it.
revoke all on function public.senses_is_valid(jsonb) from public, anon;
grant execute on function public.senses_is_valid(jsonb) to authenticated, service_role;

create function public.senses_from_monster(p jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select coalesce((
    select jsonb_object_agg(e.key, e.value)
      from jsonb_each(case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end) e
     where e.key in ('darkvision','blindsight','tremorsense','truesight','devils_sight')
       and case when jsonb_typeof(e.value) = 'number'
                then (e.value::text)::numeric = trunc((e.value::text)::numeric)
                     and (e.value::text)::numeric between 1 and 1000
                else false end
  ), '{}'::jsonb);
$$;
revoke all on function public.senses_from_monster(jsonb) from public, anon;
grant execute on function public.senses_from_monster(jsonb) to authenticated, service_role;

alter table public.characters
  add column senses jsonb not null default '{}'
  constraint characters_senses_valid check (public.senses_is_valid(senses));

alter table public.tokens
  add column senses jsonb not null default '{}'
  constraint tokens_senses_valid check (public.senses_is_valid(senses));

alter table public.maps
  add column ambient_light text not null default 'bright'
    constraint maps_ambient_light_check check (ambient_light in ('bright','dim','dark')),
  add column vision_mode text not null default 'manual'
    constraint maps_vision_mode_check check (vision_mode in ('manual','dynamic'));
