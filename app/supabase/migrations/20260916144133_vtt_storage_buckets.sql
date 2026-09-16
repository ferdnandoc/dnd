insert into storage.buckets (id, name, public)
values ('maps', 'maps', true), ('tokens', 'tokens', true)
on conflict (id) do nothing;

-- Object paths are namespaced as "{campaign_id}/{filename}" so RLS can tie
-- an upload to campaign membership without a lookup table.

create policy "dm uploads maps for their campaign"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'maps'
    and public.is_campaign_dm((storage.foldername(name))[1]::uuid)
  );

create policy "dm replaces/deletes their campaign maps"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'maps' and public.is_campaign_dm((storage.foldername(name))[1]::uuid));

create policy "dm deletes their campaign maps"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'maps' and public.is_campaign_dm((storage.foldername(name))[1]::uuid));

create policy "campaign members upload tokens"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'tokens'
    and public.is_campaign_member((storage.foldername(name))[1]::uuid)
  );

create policy "campaign members replace their uploaded tokens"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'tokens' and public.is_campaign_member((storage.foldername(name))[1]::uuid));

create policy "campaign members delete their uploaded tokens"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'tokens' and public.is_campaign_member((storage.foldername(name))[1]::uuid));
