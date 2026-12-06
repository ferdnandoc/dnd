-- Vision and light options of a token:
--   light_angle      cone of the token's light in degrees (360 is a full circle); the beam points the way
--                    the token faces (tokens.rotation).
--   night_tint       color (#rrggbb) laid over what the token sees in the dark, null for none.
--   vision_sharpness how crisp the border of light and vision is painted, 0 soft to 100 crisp.
-- Only the game master changes them: none is in the owner's list in tokens_guard_owner_columns, so the
-- owner's update of them is refused by that trigger. No RLS change, the manual fog stays the only
-- source of the read policies.
--
-- ROLLBACK (a new migration <ts>_revert_vision_light_options.sql):
--   alter table public.tokens
--     drop column if exists light_angle,
--     drop column if exists night_tint,
--     drop column if exists vision_sharpness;

alter table public.tokens
  add column light_angle smallint not null default 360
    constraint tokens_light_angle_range check (light_angle between 10 and 360),
  add column night_tint text
    constraint tokens_night_tint_hex check (night_tint is null or night_tint ~ '^#[0-9a-fA-F]{6}$'),
  add column vision_sharpness smallint not null default 50
    constraint tokens_vision_sharpness_range check (vision_sharpness between 0 and 100);
