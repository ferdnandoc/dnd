-- Map folders join the realtime publication. The map strip subscribes to map_folders, and Realtime
-- refuses a whole channel when one of its tables is not published: the strip never received an update,
-- so players were not told when the table moved to another map (found in the browser test, session A6).
-- Safe to run twice.
--
-- ROLLBACK (run as postgres):
--   alter publication supabase_realtime drop table public.map_folders;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'map_folders'
  ) then
    alter publication supabase_realtime add table public.map_folders;
  end if;
end
$$;
