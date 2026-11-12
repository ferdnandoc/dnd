-- Table log: chat messages and server-side dice rolls ------------------------

create table public.chat_messages (
  id                uuid primary key default gen_random_uuid(),
  campaign_id       uuid not null references public.campaigns(id) on delete cascade,
  author_user_id    uuid not null references public.profiles(id),
  kind              text not null check (kind in ('message', 'roll')),
  body              text not null default '' check (char_length(body) <= 2000),
  roll              jsonb,
  visibility        text not null default 'public' check (visibility in ('public', 'gm', 'whisper')),
  recipient_user_id uuid references public.profiles(id),
  created_at        timestamptz not null default now(),
  check ((kind = 'roll') = (roll is not null)),
  check ((visibility = 'whisper') = (recipient_user_id is not null)),
  check (kind = 'message' or visibility <> 'whisper')
);

create index chat_messages_campaign_created_idx on public.chat_messages (campaign_id, created_at desc);

alter table public.chat_messages enable row level security;

-- Keep table privileges minimal. anon gets nothing. authenticated may read
-- (filtered by RLS) and insert only the columns a client is allowed to choose:
-- id and created_at are always server defaults, and roll is written only by
-- public.roll_dice. No update (messages are immutable), no delete (the log is
-- cleared through public.clear_chat_log), no truncate (it would bypass RLS).
revoke all on table public.chat_messages from anon, authenticated;
grant select on table public.chat_messages to authenticated;
grant insert (campaign_id, author_user_id, kind, body, visibility, recipient_user_id)
  on table public.chat_messages to authenticated;

create policy "members can read visible chat messages"
  on public.chat_messages for select
  to authenticated
  using (
    public.is_campaign_member(campaign_id)
    and (
      visibility = 'public'
      or (visibility = 'gm' and (author_user_id = auth.uid() or public.is_campaign_dm(campaign_id)))
      or (visibility = 'whisper' and (author_user_id = auth.uid() or recipient_user_id = auth.uid()))
    )
  );

-- Clients may only post plain messages. Rolls go through public.roll_dice.
create policy "members can post messages as themselves"
  on public.chat_messages for insert
  to authenticated
  with check (
    kind = 'message'
    and author_user_id = auth.uid()
    and public.is_campaign_member(campaign_id)
    and visibility in ('public', 'whisper')
    and char_length(btrim(body)) > 0
    and (
      recipient_user_id is null
      or (
        recipient_user_id <> auth.uid()
        and exists (
          select 1 from public.campaign_members m
          where m.campaign_id = chat_messages.campaign_id
            and m.user_id = chat_messages.recipient_user_id
        )
      )
    )
  );

-- No update or delete policy: messages are immutable, and the only delete path
-- is public.clear_chat_log below.

-- roll_dice ------------------------------------------------------------------
-- p_terms uses the Term[] shape from src/lib/dice.ts. Dice are rolled here so
-- clients cannot forge results. Returns the inserted row.
create or replace function public.roll_dice(
  p_campaign_id uuid,
  p_terms       jsonb,
  p_label       text default '',
  p_visibility  text default 'public'
)
returns public.chat_messages
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  v_term       jsonb;
  v_idx        integer := 0;
  v_type       text;
  v_sign       integer;
  v_count      integer;
  v_sides      integer;
  v_value      integer;
  v_keep_mode  text;
  v_keep_n     integer;
  v_rolls      integer[];
  v_kept       boolean[];
  v_keep_idx   integer[];
  v_bytes      bytea;
  v_subtotal   integer;
  v_total      integer := 0;
  v_expression text := '';
  v_out_terms  jsonb := '[]'::jsonb;
  v_row        public.chat_messages;
  i            integer;
begin
  if not public.is_campaign_member(p_campaign_id) then
    raise exception 'not a campaign member';
  end if;

  if p_visibility is null or p_visibility not in ('public', 'gm') then
    raise exception 'invalid roll';
  end if;

  if p_terms is null or jsonb_typeof(p_terms) <> 'array'
     or jsonb_array_length(p_terms) < 1 or jsonb_array_length(p_terms) > 20 then
    raise exception 'invalid roll';
  end if;

  for v_term in select value from jsonb_array_elements(p_terms) loop
    v_idx := v_idx + 1;

    if jsonb_typeof(v_term) <> 'object'
       or jsonb_typeof(v_term->'type') is distinct from 'string'
       or jsonb_typeof(v_term->'sign') is distinct from 'number'
       or (v_term->>'sign') not in ('1', '-1') then
      raise exception 'invalid roll';
    end if;
    v_type := v_term->>'type';
    v_sign := (v_term->>'sign')::integer;

    if v_type = 'const' then
      -- Integers only; the digit cap keeps the cast from overflowing.
      if jsonb_typeof(v_term->'value') is distinct from 'number'
         or (v_term->>'value') !~ '^[0-9]{1,6}$' then
        raise exception 'invalid roll';
      end if;
      v_value := (v_term->>'value')::integer;
      if v_value < 0 or v_value > 10000 then
        raise exception 'invalid roll';
      end if;

      v_subtotal := v_sign * v_value;
      v_out_terms := v_out_terms || jsonb_build_array(jsonb_build_object(
        'type', 'const', 'sign', v_sign, 'value', v_value, 'subtotal', v_subtotal));
      v_expression := v_expression
        || case when v_sign = -1 then '-' when v_idx = 1 then '' else '+' end
        || v_value::text;

    elsif v_type = 'dice' then
      if jsonb_typeof(v_term->'count') is distinct from 'number'
         or (v_term->>'count') !~ '^[0-9]{1,6}$'
         or jsonb_typeof(v_term->'sides') is distinct from 'number'
         or (v_term->>'sides') !~ '^[0-9]{1,6}$' then
        raise exception 'invalid roll';
      end if;
      v_count := (v_term->>'count')::integer;
      v_sides := (v_term->>'sides')::integer;
      if v_count < 1 or v_count > 100 or v_sides < 2 or v_sides > 1000 then
        raise exception 'invalid roll';
      end if;

      v_keep_mode := null;
      v_keep_n := null;
      if v_term->'keep' is not null and jsonb_typeof(v_term->'keep') <> 'null' then
        if jsonb_typeof(v_term->'keep') <> 'object'
           or jsonb_typeof(v_term->'keep'->'mode') is distinct from 'string'
           or (v_term->'keep'->>'mode') not in ('h', 'l')
           or jsonb_typeof(v_term->'keep'->'n') is distinct from 'number'
           or (v_term->'keep'->>'n') !~ '^[0-9]{1,6}$' then
          raise exception 'invalid roll';
        end if;
        v_keep_mode := v_term->'keep'->>'mode';
        v_keep_n := (v_term->'keep'->>'n')::integer;
        if v_keep_n < 1 or v_keep_n > v_count then
          raise exception 'invalid roll';
        end if;
      end if;

      v_rolls := array[]::integer[];
      for i in 1..v_count loop
        v_bytes := extensions.gen_random_bytes(4);
        v_rolls := v_rolls || (((get_byte(v_bytes, 0)::bigint << 24)
                              | (get_byte(v_bytes, 1)::bigint << 16)
                              | (get_byte(v_bytes, 2)::bigint << 8)
                              | get_byte(v_bytes, 3)::bigint) % v_sides + 1)::integer;
      end loop;

      if v_keep_mode is null then
        v_kept := array_fill(true, array[v_count]);
      else
        -- Keep the n highest (h) or lowest (l); ties keep the lower index.
        select array_agg(u.i) into v_keep_idx
        from (
          select r.i
          from unnest(v_rolls) with ordinality as r(v, i)
          order by case when v_keep_mode = 'h' then -r.v else r.v end, r.i
          limit v_keep_n
        ) u;
        v_kept := array[]::boolean[];
        for i in 1..v_count loop
          v_kept := v_kept || (i = any(v_keep_idx));
        end loop;
      end if;

      select coalesce(sum(r.v), 0) into v_subtotal
      from unnest(v_rolls, v_kept) as r(v, k)
      where r.k;
      v_subtotal := v_sign * v_subtotal;

      v_out_terms := v_out_terms || jsonb_build_array(jsonb_build_object(
        'type', 'dice',
        'sign', v_sign,
        'count', v_count,
        'sides', v_sides,
        'keep', case when v_keep_mode is null then 'null'::jsonb
                     else jsonb_build_object('mode', v_keep_mode, 'n', v_keep_n) end,
        'rolls', to_jsonb(v_rolls),
        'kept', to_jsonb(v_kept),
        'subtotal', v_subtotal));
      v_expression := v_expression
        || case when v_sign = -1 then '-' when v_idx = 1 then '' else '+' end
        || v_count::text || 'd' || v_sides::text
        || case when v_keep_mode is null then '' else 'k' || v_keep_mode || v_keep_n::text end;

    else
      raise exception 'invalid roll';
    end if;

    v_total := v_total + v_subtotal;
  end loop;

  insert into public.chat_messages (campaign_id, author_user_id, kind, body, roll, visibility)
  values (
    p_campaign_id,
    auth.uid(),
    'roll',
    left(btrim(coalesce(p_label, '')), 2000),
    jsonb_build_object('expression', v_expression, 'terms', v_out_terms, 'total', v_total),
    p_visibility
  )
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.roll_dice(uuid, jsonb, text, text) from public, anon;
grant execute on function public.roll_dice(uuid, jsonb, text, text) to authenticated;

-- clear_chat_log ---------------------------------------------------------------
-- Lets the DM wipe the whole log of a campaign, including whispers between
-- players that the DM cannot read.
create or replace function public.clear_chat_log(p_campaign_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  if not public.is_campaign_dm(p_campaign_id) then
    raise exception 'not the campaign dm';
  end if;

  delete from public.chat_messages where campaign_id = p_campaign_id;
end;
$$;

revoke all on function public.clear_chat_log(uuid) from public, anon;
grant execute on function public.clear_chat_log(uuid) to authenticated;

alter publication supabase_realtime add table public.chat_messages;
