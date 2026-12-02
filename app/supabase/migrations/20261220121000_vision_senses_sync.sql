-- Vision, phase F1a: copy senses to the token (privileged part, SECURITY DEFINER triggers).
-- Why copy: the RLS of characters shows a sheet only to its owner and the GM, so the client of
-- an ally cannot read it. With the copy, a change on a sheet reaches every board as a normal
-- UPDATE of the token (useBoardSync already listens to tokens), and monster tokens use the
-- same column.
--
--   * tokens_senses_from_source(): before insert or update of character_id, monster_slug on
--     tokens. With a sheet, copies characters.senses (same campaign only); otherwise with a
--     monster slug copies senses_from_monster(compendium_monsters.senses) (unknown slug gives
--     '{}'); with no source keeps the value sent (insert) or the previous one (update). It only
--     recopies when the source changes, so senses typed by the GM survive other edits.
--     SECURITY DEFINER because the RLS hides characters and some monsters from the caller. The
--     monster pack was already checked by tokens_monster_pack_visible, which fires before it.
--   * characters_sync_token_senses(): after update of senses on characters. Writes only
--     tokens.senses, only for tokens of that sheet in the same campaign. SECURITY DEFINER
--     because a player who edits the own sheet cannot write to a token; inside it current_user
--     is the function owner, so tokens_guard_owner_columns does not block it. A player still
--     cannot write tokens.senses directly (the guard blocks it).
-- Trigger order on tokens (alphabetical, before): tokens_a_guard_owner_columns,
-- tokens_character_same_campaign, tokens_monster_pack_visible, tokens_senses_from_source,
-- tokens_size_from_creature_size. Neither function is callable through the API.
--
-- ROLLBACK (a new migration <ts>_revert_vision_senses_sync.sql):
--   drop trigger if exists characters_sync_token_senses on public.characters;
--   drop trigger if exists tokens_senses_from_source on public.tokens;
--   drop function if exists public.characters_sync_token_senses();
--   drop function if exists public.tokens_senses_from_source();
-- Values already copied stay in tokens.senses (harmless: the column stays valid).

create function public.tokens_senses_from_source() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE'
     and new.character_id is not distinct from old.character_id
     and new.monster_slug is not distinct from old.monster_slug then
    return new; -- only recopy when the source changes
  end if;
  if new.character_id is not null then
    new.senses := coalesce(
      (select c.senses from public.characters c
        where c.id = new.character_id and c.campaign_id = new.campaign_id),
      '{}'::jsonb);
  elsif new.monster_slug is not null then
    new.senses := coalesce(
      (select public.senses_from_monster(m.senses) from public.compendium_monsters m
        where m.slug = new.monster_slug),
      '{}'::jsonb);
  end if;
  return new; -- no source: keeps the value sent (insert) or the previous one (update that unlinks)
end;
$$;

create trigger tokens_senses_from_source
  before insert or update of character_id, monster_slug on public.tokens
  for each row execute function public.tokens_senses_from_source();

create function public.characters_sync_token_senses() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.tokens t set senses = new.senses
   where t.character_id = new.id
     and t.campaign_id = new.campaign_id
     and t.senses is distinct from new.senses;
  return null;
end;
$$;

create trigger characters_sync_token_senses
  after update of senses on public.characters
  for each row when (new.senses is distinct from old.senses)
  execute function public.characters_sync_token_senses();

revoke execute on function public.tokens_senses_from_source() from public, anon, authenticated;
revoke execute on function public.characters_sync_token_senses() from public, anon, authenticated;

-- One-off backfill: monster tokens that already exist get the senses of their monster. Sheets
-- start empty, so tokens with a sheet stay '{}'.
update public.tokens t set senses = public.senses_from_monster(m.senses)
  from public.compendium_monsters m
 where t.monster_slug = m.slug
   and t.character_id is null
   and t.senses = '{}'::jsonb
   and public.senses_from_monster(m.senses) <> '{}'::jsonb;
