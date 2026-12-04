-- Token rotation: the direction a token faces, in degrees (0 up, 90 right, 180 down, 270 left).
-- The owner of a token may turn it, like moving it. A later migration can read the same angle as
-- the direction of the vision cone.
--
-- ROLLBACK (a new migration <ts>_revert_token_rotation.sql): restore the guard from
-- 20261225120000_vision_lights.sql (section 4), then
--   alter table public.tokens drop column if exists rotation;

alter table public.tokens
  add column rotation smallint not null default 0
    constraint tokens_rotation_range check (rotation >= 0 and rotation < 360);

-- Same body as 20261225120000_vision_lights.sql, with 'rotation' added to what the owner may write.
create or replace function public.tokens_guard_owner_columns()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if current_user = 'authenticated' and not public.is_campaign_dm(old.campaign_id) then
    if (to_jsonb(new) - 'grid_col' - 'grid_row' - 'updated_at' - 'light_bright_ft' - 'light_dim_ft' - 'flying' - 'rotation')
       is distinct from
       (to_jsonb(old) - 'grid_col' - 'grid_row' - 'updated_at' - 'light_bright_ft' - 'light_dim_ft' - 'flying' - 'rotation') then
      raise exception 'only the dm can change this token field';
    end if;
    if (new.light_bright_ft is distinct from old.light_bright_ft and new.light_bright_ft > 120)
       or (new.light_dim_ft is distinct from old.light_dim_ft and new.light_dim_ft > 120) then
      raise exception 'light too large';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.tokens_guard_owner_columns() from public, anon, authenticated;
