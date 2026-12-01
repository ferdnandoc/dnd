-- Usernames: every user picks a site-wide unique username on first entry (and can change
-- it later from /profile). profiles.display_name keeps being the column the whole app
-- shows (chat, sheets, rosters, tokens); this migration makes it a real, unique,
-- validated username and stops the e-mail from ever being used as a name.
--
-- Do not apply to production before review (stacked on the invite-only migration).
--
-- RULES (the database is the source of truth; src/lib/username.ts mirrors them):
--   * after normalization (NFC, trim, runs of spaces collapsed to one) the name has
--     3 to 24 characters;
--   * only A-Z, a-z, digits, space, hyphen, underscore and the Latin-1 letters
--     U+00C0-U+00FF (without U+00D7 and U+00F7). Nothing else: no Cyrillic, Greek,
--     dotless i, long s, fullwidth forms or other lookalikes of ASCII letters;
--   * no '@' (it must never look like an e-mail);
--   * unique, ignoring upper/lower case and outer/duplicate spaces: the key is
--     lower(btrim(display_name)). Accents are NOT folded for uniqueness on purpose
--     (decision of the owner): "Jose" and "Jose with accent" are different names.
--     FUTURE ALTERNATIVE: make the unique key username_fold(display_name) instead, so
--     accent variants collide too (needs a data check for duplicates first);
--   * reserved, compared against username_fold(name) (lower case, accents mapped to
--     ASCII with an explicit table identical in src/lib/username.ts), so "Admin",
--     "Admin with accent" and similar are all reserved: admin, dm, gm, system,
--     moderator, mestre, narrador, everyone, all.
--
-- ERRORS of choose_username (stable codes in the exception message, detail in HINT):
--   invalid_username (hint: has_at_sign | bad_chars | too_short | too_long),
--   username_reserved, username_taken, invite_required (42501), not_authenticated (28000).
--
-- AVAILABILITY CHECK / ENUMERATION: is_username_available(name) returns only a boolean and
-- is callable only by invited users. It reveals whether a username exists, never whose it
-- is and never an e-mail. Usernames are not secret (campaign mates already see them) and
-- the site is invite-only (a handful of friends), so this was preferred to a
-- submit-and-see-the-error form. Remove the function and the call in the form if that
-- trade-off changes (the RPC alone still reports username_taken).
--
-- SESSION STATE: session_state() returns {invited, username_set} for the caller in ONE
-- round trip. The proxy uses it instead of has_site_invite(), so the first-entry redirect
-- costs no extra request.
--
-- EXISTING PROFILES: username_set = true when the current display_name already satisfies
-- the rules and is not a duplicate. A profile whose name breaks the rules (for example an
-- e-mail used as name) or duplicates an older one gets a provisional name and
-- username_set = false, so that person is asked to choose on the next visit.
--
-- ROLLBACK (run as postgres, in this order):
--   begin;
--   drop function if exists public.choose_username(text);
--   drop function if exists public.is_username_available(text);
--   drop function if exists public.session_state();
--   drop index if exists public.profiles_username_unique;
--   -- restore the previous signup trigger body (name = full_name, else e-mail):
--   create or replace function public.handle_new_user() returns trigger
--     language plpgsql security definer set search_path = public as $f$
--     begin
--       insert into public.profiles (id, email, display_name)
--       values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', new.email));
--       return new;
--     end; $f$;
--   drop function if exists public.provisional_username(text, uuid);
--   drop function if exists public.repair_usernames();
--   drop function if exists public.username_fold(text);
--   drop function if exists public.username_problem(text);
--   drop function if exists public.normalize_username(text);
--   alter table public.profiles drop column username_set;
--   -- the UPDATE revoke can stay; to allow direct renames again (not recommended):
--   -- grant update (display_name) on public.profiles to authenticated;
--   commit;

-- 1. Column ---------------------------------------------------------------------------
alter table public.profiles add column username_set boolean not null default false;

-- 2. Pure helpers (internal: only SECURITY DEFINER functions call them) ----------------
create function public.normalize_username(p_name text) returns text
language sql immutable set search_path = public as $$
  select btrim(regexp_replace(coalesce(normalize(p_name, nfc), ''), ' {2,}', ' ', 'g'));
$$;

-- Reserved-name key: accents mapped to ASCII with an explicit table (the same one is in
-- src/lib/username.ts), then lower case. U+0130 and U+0131 map to 'i' on purpose.
create function public.username_fold(p_name text) returns text
language sql immutable set search_path = public as $$
  select lower(translate(p_name,
    'ÀÁÂÃÄÅàáâãäåÇçÈÉÊËèéêëÌÍÎÏìíîïÐðÑñÒÓÔÕÖØòóôõöøÙÚÛÜùúûüÝýÿİı',
    'aaaaaaaaaaaacceeeeeeeeiiiiiiiiddnnoooooooooooouuuuuuuuyyyii'));
$$;

-- NULL when the (already normalized) name follows the format rules, else the reason.
-- Uniqueness is checked separately. Precedence: has_at_sign, bad_chars, bad_spacing,
-- reserved, too_short, too_long (so 'dm' and 'gm' report reserved, not too short).
create function public.username_problem(p_name text) returns text
language sql immutable set search_path = public as $$
  select case
    when p_name is null then 'too_short'
    when position('@' in p_name) > 0 then 'has_at_sign'
    when p_name !~ '^[A-Za-z0-9 _À-ÖØ-öø-ÿ-]*$' then 'bad_chars'
    when p_name <> btrim(p_name) or p_name ~ ' {2,}' then 'bad_spacing'
    when public.username_fold(p_name) = any (array['admin', 'dm', 'gm', 'system', 'moderator', 'mestre', 'narrador', 'everyone', 'all']) then 'reserved'
    when char_length(p_name) < 3 then 'too_short'
    when char_length(p_name) > 24 then 'too_long'
    else null
  end;
$$;

-- A valid, currently free name that never contains an e-mail. Candidates, in order: the
-- cleaned full name; the cleaned full name + '-' + tail of the user id (longer tails on
-- each step); 'player-' + tail. A full name containing '@' is ignored entirely.
create function public.provisional_username(p_full_name text, p_id uuid) returns text
language plpgsql set search_path = public as $$
declare
  v_hex text := replace(p_id::text, '-', '');
  v_base text;
  v_cand text;
  v_n int;
begin
  v_base := case when p_full_name is null or position('@' in p_full_name) > 0 then ''
    else btrim(regexp_replace(
           regexp_replace(normalize(p_full_name, nfc), '[^A-Za-z0-9 _À-ÖØ-öø-ÿ-]', '', 'g'),
           ' {2,}', ' ', 'g')) end;

  v_cand := v_base;
  if public.username_problem(v_cand) is null
     and not exists (select 1 from public.profiles where lower(btrim(display_name)) = lower(v_cand)) then
    return v_cand;
  end if;

  foreach v_n in array array[6, 8, 10, 12, 14, 17] loop
    v_cand := case when char_length(v_base) > 0
      then btrim(left(v_base, 23 - v_n)) || '-' || right(v_hex, v_n)
      else 'player-' || right(v_hex, v_n) end;
    if public.username_problem(v_cand) is null
       and not exists (select 1 from public.profiles where lower(btrim(display_name)) = lower(v_cand)) then
      return v_cand;
    end if;
    -- the cleaned name was unusable (too short or reserved): try the neutral prefix too
    v_cand := 'player-' || right(v_hex, v_n);
    if not exists (select 1 from public.profiles where lower(btrim(display_name)) = lower(v_cand)) then
      return v_cand;
    end if;
  end loop;

  return 'player-' || left(md5(random()::text || clock_timestamp()::text || v_hex), 17);
end;
$$;

revoke all on function public.normalize_username(text) from public, anon, authenticated;
revoke all on function public.username_problem(text) from public, anon, authenticated;
revoke all on function public.username_fold(text) from public, anon, authenticated;
revoke all on function public.provisional_username(text, uuid) from public, anon, authenticated;

-- 3. Existing profiles: keep valid, unique names; give the rest a provisional one -------
-- Only the migration calls this (and the pgTAP test, as postgres). It keeps no backup:
-- the old values would be e-mails or duplicates, which is what is being repaired.
create function public.repair_usernames() returns void
language plpgsql set search_path = public as $$
declare
  r record;
begin
  for r in select id, display_name from public.profiles order by created_at, id loop
    if public.username_problem(r.display_name) is not null
       or exists (
         select 1 from public.profiles o
          where o.id <> r.id and o.username_set
            and lower(btrim(o.display_name)) = lower(btrim(r.display_name))
       ) then
      update public.profiles
         set display_name = public.provisional_username(
               case when position('@' in r.display_name) > 0 then null else r.display_name end, r.id),
             username_set = false
       where id = r.id;
    else
      update public.profiles set username_set = true where id = r.id;
    end if;
  end loop;
end;
$$;
revoke all on function public.repair_usernames() from public, anon, authenticated;

select public.repair_usernames();

-- 4. Uniqueness -------------------------------------------------------------------------
create unique index profiles_username_unique on public.profiles (lower(btrim(display_name)));

-- 5. Signup: never the e-mail as name, never fail on a name collision --------------------
-- The invite gate (before insert on auth.users) still runs first and is untouched.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_name text;
  v_try int;
begin
  begin
    for v_try in 1..4 loop
      v_name := public.provisional_username(new.raw_user_meta_data->>'full_name', new.id);
      begin
        insert into public.profiles (id, email, display_name, username_set)
        values (new.id, new.email, v_name, false);
        return new;
      exception when unique_violation then
        -- a concurrent signup took the same name between the check and the insert: pick again
        null;
      end;
    end loop;
  exception when others then
    -- any failure while generating a name must not break the signup: fall through
    null;
  end;

  -- last resort, practically unique (derived from the user id)
  insert into public.profiles (id, email, display_name, username_set)
  values (new.id, new.email, 'player-' || right(replace(new.id::text, '-', ''), 17), false);
  return new;
end;
$$;

-- 6. RPCs -------------------------------------------------------------------------------
create function public.choose_username(p_name text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_name text;
  v_problem text;
  v_rows int;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.has_site_invite() then
    raise exception 'invite_required' using errcode = '42501';
  end if;

  v_name := public.normalize_username(p_name);
  v_problem := public.username_problem(v_name);
  if v_problem = 'reserved' then
    raise exception 'username_reserved' using errcode = 'P0001', hint = v_problem;
  elsif v_problem is not null then
    raise exception 'invalid_username' using errcode = 'P0001', hint = v_problem;
  end if;

  if exists (
    select 1 from public.profiles
     where id <> v_uid and lower(btrim(display_name)) = lower(v_name)
  ) then
    raise exception 'username_taken' using errcode = 'P0001';
  end if;

  begin
    update public.profiles set display_name = v_name, username_set = true where id = v_uid;
    get diagnostics v_rows = row_count;
  exception when unique_violation then
    raise exception 'username_taken' using errcode = 'P0001';
  end;
  if v_rows = 0 then
    raise exception 'invite_required' using errcode = '42501';
  end if;

  return v_name;
end;
$$;

create function public.is_username_available(p_name text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  v_name text := public.normalize_username(p_name);
begin
  if auth.uid() is null or not public.has_site_invite() then
    raise exception 'invite_required' using errcode = '42501';
  end if;
  if public.username_problem(v_name) is not null then
    return false;
  end if;
  return not exists (
    select 1 from public.profiles
     where id <> auth.uid() and lower(btrim(display_name)) = lower(v_name)
  );
end;
$$;

create function public.session_state() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'invited', public.has_site_invite(),
    'username_set', (select p.username_set from public.profiles p where p.id = auth.uid())
  );
$$;

revoke all on function public.choose_username(text) from public, anon;
revoke all on function public.is_username_available(text) from public, anon;
revoke all on function public.session_state() from public, anon;
grant execute on function public.choose_username(text) to authenticated;
grant execute on function public.is_username_available(text) to authenticated;
grant execute on function public.session_state() to authenticated;

-- 7. The RPC is the only way to change a username ----------------------------------------
-- (the invite-only migration left UPDATE on display_name only; now nothing is updatable
-- by clients, so the name cannot skip validation, uniqueness or the username_set flag)
revoke update (display_name) on public.profiles from authenticated;
