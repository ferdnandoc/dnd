-- Saved Roll20 macros per character. Same access as the sheet itself: the owner or the campaign DM.
create table public.character_macros (
  id           uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters(id) on delete cascade,
  name         text not null,
  body         text not null,
  created_at   timestamptz not null default now(),
  constraint character_macros_name_length check (char_length(btrim(name)) between 1 and 80),
  constraint character_macros_body_length check (char_length(btrim(body)) between 1 and 2000)
);

create index character_macros_character_id_idx on public.character_macros (character_id);

revoke all on table public.character_macros from anon, authenticated;
grant select, insert, update, delete on table public.character_macros to authenticated;

alter table public.character_macros enable row level security;

create policy "owner or dm can manage character macros"
  on public.character_macros for all
  to authenticated
  using (exists (
    select 1 from public.characters c
    where c.id = character_macros.character_id
      and (c.owner_user_id = auth.uid() or public.is_campaign_dm(c.campaign_id))))
  with check (exists (
    select 1 from public.characters c
    where c.id = character_macros.character_id
      and (c.owner_user_id = auth.uid() or public.is_campaign_dm(c.campaign_id))));
