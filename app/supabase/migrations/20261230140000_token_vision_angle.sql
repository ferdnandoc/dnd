-- Field of view of a token's eyes, in degrees (360 sees all around). The cone points the way the
-- token faces (tokens.rotation). Only the game master changes it: it is not in the owner's list in
-- tokens_guard_owner_columns, so the owner's update of it is refused by that trigger.
--
-- ROLLBACK (a new migration <ts>_revert_token_vision_angle.sql):
--   alter table public.tokens drop column if exists vision_angle;

alter table public.tokens
  add column vision_angle smallint not null default 360
    constraint tokens_vision_angle_range check (vision_angle between 10 and 360);
