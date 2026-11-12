-- pgTAP tests for public.chat_messages (RLS) and public.roll_dice.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(31);

-- Fixtures ------------------------------------------------------------------
-- dm   = 00000000-0000-0000-0000-0000000000d1 (campaign GM)
-- p1   = 00000000-0000-0000-0000-0000000000a1 (player)
-- p2   = 00000000-0000-0000-0000-0000000000a2 (player)
-- out  = 00000000-0000-0000-0000-0000000000f1 (outsider, not a member)
-- camp = 00000000-0000-0000-0000-0000000000c1

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'dm@example.test'),
  ('00000000-0000-0000-0000-0000000000a1', 'p1@example.test'),
  ('00000000-0000-0000-0000-0000000000a2', 'p2@example.test'),
  ('00000000-0000-0000-0000-0000000000f1', 'outsider@example.test');

insert into public.campaigns (id, name, dm_user_id)
values ('00000000-0000-0000-0000-0000000000c1', 'Test campaign', '00000000-0000-0000-0000-0000000000d1');

insert into public.campaign_members (campaign_id, user_id, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'player'),
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a2', 'player');

-- Results of roll_dice calls, kept so later assertions can inspect them.
create temp table t_rolls (
  tag        text not null,
  id         uuid not null,
  kind       text,
  author     uuid,
  visibility text,
  body       text,
  roll       jsonb
);
grant all on t_rolls to authenticated;

-- Runs a statement and returns how many rows it affected.
create function pg_temp.affected(p_sql text) returns integer
language plpgsql as $$
declare
  n integer;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end;
$$;

set local role authenticated;

-- As p1 ----------------------------------------------------------------------
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);

insert into t_rolls
select 'basic', id, kind, author_user_id, visibility, body, roll
from public.roll_dice(
  '00000000-0000-0000-0000-0000000000c1',
  '[{"type":"dice","sign":1,"count":3,"sides":6,"keep":null},{"type":"const","sign":1,"value":2}]'
);

-- 1
select ok(
  (select kind = 'roll' and author = '00000000-0000-0000-0000-0000000000a1' and visibility = 'public'
   from t_rolls where tag = 'basic'),
  'roll_dice inserts a public roll authored by the caller'
);

-- 2
select is(
  (select roll->>'expression' from t_rolls where tag = 'basic'),
  '3d6+2',
  'roll expression matches formatTerms'
);

-- 3
select ok(
  (select jsonb_array_length(roll->'terms'->0->'rolls') = 3
      and (select bool_and(v::int between 1 and 6) from jsonb_array_elements_text(roll->'terms'->0->'rolls') v)
   from t_rolls where tag = 'basic'),
  '3d6 produces 3 values between 1 and 6'
);

-- 4
select ok(
  (select (roll->>'total')::int
          = (select sum(v::int) from jsonb_array_elements_text(roll->'terms'->0->'rolls') v) + 2
   from t_rolls where tag = 'basic'),
  'total equals the sum of the dice plus the constant'
);

insert into t_rolls
select 'kh', id, kind, author_user_id, visibility, body, roll
from public.roll_dice(
  '00000000-0000-0000-0000-0000000000c1',
  '[{"type":"dice","sign":1,"count":4,"sides":6,"keep":{"mode":"h","n":3}}]'
);

-- 5
select ok(
  (with t as (select roll->'terms'->0 as term from t_rolls where tag = 'kh'),
        d as (
          select r.v::int as v, k.v::boolean as kept
          from t,
               jsonb_array_elements_text(t.term->'rolls') with ordinality r(v, i)
               join jsonb_array_elements_text(t.term->'kept') with ordinality k(v, i) using (i)
        )
   select (select count(*) from d where kept) = 3
      and (select max(v) from d where not kept) <= (select min(v) from d where kept)),
  '4d6kh3 keeps exactly 3 dice and drops the lowest'
);

insert into t_rolls
select 'kl', id, kind, author_user_id, visibility, body, roll
from public.roll_dice(
  '00000000-0000-0000-0000-0000000000c1',
  '[{"type":"dice","sign":-1,"count":2,"sides":20,"keep":{"mode":"l","n":1}}]'
);

-- 6
select ok(
  (select (roll->>'total')::int < 0
      and (roll->>'total')::int = -(select min(v::int) from jsonb_array_elements_text(roll->'terms'->0->'rolls') v)
   from t_rolls where tag = 'kl'),
  '-2d20kl1 totals the negated lowest die'
);

insert into t_rolls
select 'coin', r.id, r.kind, r.author_user_id, r.visibility, r.body, r.roll
from generate_series(1, 200) g
cross join lateral public.roll_dice(
  '00000000-0000-0000-0000-0000000000c1',
  '[{"type":"dice","sign":1,"count":1,"sides":2,"keep":null}]',
  'coin ' || g
) r;

-- 7
select is(
  (select array_agg(distinct (roll->'terms'->0->'rolls'->>0)::int order by (roll->'terms'->0->'rolls'->>0)::int)
   from t_rolls where tag = 'coin'),
  array[1, 2],
  '1d2 rolled 200 times yields both 1 and 2 and nothing else'
);

insert into t_rolls
select 'label', id, kind, author_user_id, visibility, body, roll
from public.roll_dice(
  '00000000-0000-0000-0000-0000000000c1',
  '[{"type":"dice","sign":1,"count":1,"sides":20,"keep":null}]',
  '  Stealth  '
);

-- 8
select is((select body from t_rolls where tag = 'label'), 'Stealth', 'label is trimmed into body');

-- 9 (outsider)
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000f1', 'role', 'authenticated')::text, true);
select throws_ok(
  $$select public.roll_dice('00000000-0000-0000-0000-0000000000c1', '[{"type":"dice","sign":1,"count":1,"sides":20,"keep":null}]')$$,
  'P0001', 'not a campaign member',
  'outsider cannot roll in the campaign'
);

-- Back to p1 for validation tests
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);

-- 10
select throws_ok(
  $$select public.roll_dice('00000000-0000-0000-0000-0000000000c1', '[{"type":"dice","sign":1,"count":100000,"sides":6,"keep":null}]')$$,
  'P0001', 'invalid roll',
  'dice count above the limit is rejected'
);

-- 11
select throws_ok(
  $$select public.roll_dice('00000000-0000-0000-0000-0000000000c1', '[{"type":"dice","sign":1,"count":1,"sides":1,"keep":null}]')$$,
  'P0001', 'invalid roll',
  'a one-sided die is rejected'
);

-- 12
select throws_ok(
  $$select public.roll_dice('00000000-0000-0000-0000-0000000000c1', '[{"type":"dice","sign":1,"count":2,"sides":6,"keep":{"mode":"h","n":3}}]')$$,
  'P0001', 'invalid roll',
  'keeping more dice than rolled is rejected'
);

-- 13a
select throws_ok(
  $$select public.roll_dice('00000000-0000-0000-0000-0000000000c1', '[]')$$,
  'P0001', 'invalid roll',
  'an empty term list is rejected'
);

-- 13b
select throws_ok(
  $$select public.roll_dice(
      '00000000-0000-0000-0000-0000000000c1',
      (select jsonb_agg(jsonb_build_object('type', 'const', 'sign', 1, 'value', 1)) from generate_series(1, 21)))$$,
  'P0001', 'invalid roll',
  'more than 20 terms is rejected'
);

-- 14
select throws_ok(
  $$select public.roll_dice('00000000-0000-0000-0000-0000000000c1', '[{"type":"dice","sign":1,"count":1,"sides":20,"keep":null}]', '', 'whisper')$$,
  'P0001', 'invalid roll',
  'rolls cannot be whispered'
);

-- 15
select throws_ok(
  $$insert into public.chat_messages (campaign_id, author_user_id, kind, roll)
    values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'roll',
            '{"expression":"1d20","terms":[],"total":20}')$$,
  '42501', null,
  'clients cannot insert forged rolls'
);

-- 16
select throws_ok(
  $$insert into public.chat_messages (campaign_id, author_user_id, kind, body)
    values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a2', 'message', 'hi')$$,
  '42501', null,
  'clients cannot post as another user'
);

-- 17
select throws_ok(
  $$insert into public.chat_messages (campaign_id, author_user_id, kind, body)
    values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'message', '   ')$$,
  '42501', null,
  'blank messages are rejected'
);

-- 18 (outsider)
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000f1', 'role', 'authenticated')::text, true);
select throws_ok(
  $$insert into public.chat_messages (campaign_id, author_user_id, kind, body)
    values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000f1', 'message', 'hi')$$,
  '42501', null,
  'outsider cannot post in the campaign'
);

-- 19
select is_empty(
  $$select 1 from public.chat_messages where campaign_id = '00000000-0000-0000-0000-0000000000c1'$$,
  'outsider cannot read the campaign log'
);

-- 20: p1 rolls secretly to the GM; p2 cannot see it
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
insert into t_rolls
select 'gm', id, kind, author_user_id, visibility, body, roll
from public.roll_dice(
  '00000000-0000-0000-0000-0000000000c1',
  '[{"type":"dice","sign":1,"count":1,"sides":20,"keep":null}]',
  'secret', 'gm'
);

select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select is_empty(
  $$select 1 from public.chat_messages where id = (select id from t_rolls where tag = 'gm')$$,
  'another player cannot see a GM roll'
);

-- 21a
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select is(
  (select count(*)::int from public.chat_messages where id = (select id from t_rolls where tag = 'gm')),
  1,
  'the GM sees a GM roll'
);

-- 21b
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is(
  (select count(*)::int from public.chat_messages where id = (select id from t_rolls where tag = 'gm')),
  1,
  'the author sees their own GM roll'
);

-- 22: p1 whispers to p2
insert into public.chat_messages (id, campaign_id, author_user_id, kind, body, visibility, recipient_user_id)
values ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000c1',
        '00000000-0000-0000-0000-0000000000a1', 'message', 'psst', 'whisper',
        '00000000-0000-0000-0000-0000000000a2');

select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a2', 'role', 'authenticated')::text, true);
select is(
  (select count(*)::int from public.chat_messages where id = '00000000-0000-0000-0000-0000000000e1'),
  1,
  'the recipient sees the whisper'
);

select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select is(
  (select count(*)::int from public.chat_messages where id = '00000000-0000-0000-0000-0000000000e1'),
  1,
  'the author sees the whisper'
);

select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
select is_empty(
  $$select 1 from public.chat_messages where id = '00000000-0000-0000-0000-0000000000e1'$$,
  'the GM does not see a whisper between players'
);

-- 23a
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
select throws_ok(
  $$insert into public.chat_messages (campaign_id, author_user_id, kind, body, visibility, recipient_user_id)
    values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'message', 'hi',
            'whisper', '00000000-0000-0000-0000-0000000000f1')$$,
  '42501', null,
  'cannot whisper to someone outside the campaign'
);

-- 23b
select throws_ok(
  $$insert into public.chat_messages (campaign_id, author_user_id, kind, body, visibility, recipient_user_id)
    values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', 'message', 'hi',
            'whisper', '00000000-0000-0000-0000-0000000000a1')$$,
  '42501', null,
  'cannot whisper to yourself'
);

-- 24
insert into public.chat_messages (id, campaign_id, author_user_id, kind, body)
values ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000c1',
        '00000000-0000-0000-0000-0000000000a1', 'message', 'original');

select ok(
  pg_temp.affected($$update public.chat_messages set body = 'edited' where id = '00000000-0000-0000-0000-0000000000e2'$$) = 0
  and (select body from public.chat_messages where id = '00000000-0000-0000-0000-0000000000e2') = 'original',
  'authors cannot edit their messages'
);

-- 25
select is(
  pg_temp.affected($$delete from public.chat_messages where campaign_id = '00000000-0000-0000-0000-0000000000c1'$$),
  0,
  'players cannot delete messages'
);

-- 26
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000d1', 'role', 'authenticated')::text, true);
delete from public.chat_messages where campaign_id = '00000000-0000-0000-0000-0000000000c1';
select is_empty(
  $$select 1 from public.chat_messages where campaign_id = '00000000-0000-0000-0000-0000000000c1'$$,
  'the GM can delete every log entry they can see'
);

select * from finish();
rollback;
