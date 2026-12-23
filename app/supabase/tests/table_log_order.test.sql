-- pgTAP tests: rows of the table log written in one transaction keep their order. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(3);

select col_default_is('public', 'chat_messages', 'created_at', 'clock_timestamp()', 'each message has its own time');
select col_default_is('public', 'combat_attacks', 'created_at', 'clock_timestamp()', 'each attack card has its own time');
select ok(
  exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'map_folders'),
  'map folders are published, or Realtime refuses the whole map strip channel'
);

select * from finish();
rollback;
