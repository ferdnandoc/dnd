-- The DM can already delete any token ("dm manages tokens" is FOR ALL).
-- Players may delete only their own token, and only while the DM has not
-- locked it (same rule as moving it).
create policy "owner can delete their unlocked token"
  on public.tokens for delete
  to authenticated
  using (owner_user_id = auth.uid() and locked = false);
