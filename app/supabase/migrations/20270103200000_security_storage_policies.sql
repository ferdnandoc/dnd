-- Storage buckets 'maps' and 'tokens' (security audit D1, D2, D8).
--
-- WHAT THIS MIGRATION DOES
--   D1: remove() returned 0 rows because neither bucket had a SELECT policy, so deleted images stayed
--       public. SELECT and DELETE are created together: maps for the game master; tokens for the
--       uploader and the game master. The token UPDATE policy goes away (the app never overwrites).
--   D2: size and MIME limits per bucket. GIF and AVIF stay allowed; 'maps' also takes MP4 and WebM
--       (animated maps, up to 100 MB). SVG is refused.
--   D8: the first path segment is compared as text, so a non UUID folder is refused, not a cast error.
--
-- Inside the subqueries it has to be objects.name: campaigns also has a "name" column.
--
-- Files removed in the app before this migration are still in the buckets. Clean them through the
-- Storage API (Supabase refuses direct deletes on storage.objects).
--
-- ROLLBACK (a new migration): drop the policies created here, re-create the ones of
-- 20260916144133_vtt_storage_buckets.sql and set file_size_limit and allowed_mime_types to null.

begin;

drop policy if exists "dm uploads maps for their campaign" on storage.objects;
drop policy if exists "dm replaces/deletes their campaign maps" on storage.objects;
drop policy if exists "dm deletes their campaign maps" on storage.objects;
drop policy if exists "campaign members upload tokens" on storage.objects;
drop policy if exists "campaign members replace their uploaded tokens" on storage.objects;
drop policy if exists "campaign members delete their uploaded tokens" on storage.objects;

create policy "dm uploads maps for their campaign"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'maps'
    and exists (select 1 from public.campaigns c
                 where c.id::text = (storage.foldername(objects.name))[1] and public.is_campaign_dm(c.id))
  );

create policy "dm reads their campaign maps"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'maps'
    and exists (select 1 from public.campaigns c
                 where c.id::text = (storage.foldername(objects.name))[1] and public.is_campaign_dm(c.id))
  );

create policy "dm replaces/deletes their campaign maps"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'maps'
    and exists (select 1 from public.campaigns c
                 where c.id::text = (storage.foldername(objects.name))[1] and public.is_campaign_dm(c.id))
  );

create policy "dm deletes their campaign maps"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'maps'
    and exists (select 1 from public.campaigns c
                 where c.id::text = (storage.foldername(objects.name))[1] and public.is_campaign_dm(c.id))
  );

create policy "campaign members upload tokens"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'tokens'
    and exists (select 1 from public.campaigns c
                 where c.id::text = (storage.foldername(objects.name))[1] and public.is_campaign_member(c.id))
  );

create policy "uploader and dm read tokens"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'tokens'
    and (
      owner_id = auth.uid()::text
      or exists (select 1 from public.campaigns c
                  where c.id::text = (storage.foldername(objects.name))[1] and public.is_campaign_dm(c.id))
    )
  );

create policy "uploader and dm delete tokens"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'tokens'
    and (
      owner_id = auth.uid()::text
      or exists (select 1 from public.campaigns c
                  where c.id::text = (storage.foldername(objects.name))[1] and public.is_campaign_dm(c.id))
    )
  );

update storage.buckets
   set file_size_limit = 104857600,
       allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif', 'video/mp4', 'video/webm']
 where id = 'maps';

update storage.buckets
   set file_size_limit = 20971520,
       allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif']
 where id = 'tokens';

commit;
