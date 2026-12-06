-- Directional light and edge sharpness for the lights of a map (map_lights), like the ones a token got
-- in 20261231220000_vision_light_options:
--   light_angle     cone of the light in degrees, 360 is a full circle (10 to 360).
--   light_rotation  direction the cone points, in degrees, 0 up and clockwise (0 to 359).
--   light_sharpness how crisp the edge of this light is painted, 0 soft to 100 crisp.
-- The defaults (full circle, up, normal sharpness) keep every existing light exactly as it was.
-- Only the game master writes map_lights (policy "dm manages map lights"), so no policy or guard
-- changes; the read policy is untouched, and a player's row simply carries the new columns.
--
-- ROLLBACK (a new migration <ts>_revert_map_light_options.sql):
--   alter table public.map_lights
--     drop column if exists light_angle,
--     drop column if exists light_rotation,
--     drop column if exists light_sharpness;
-- Rolling back loses the cone, direction and sharpness of the lights placed meanwhile.

alter table public.map_lights
  add column light_angle smallint not null default 360
    constraint map_lights_light_angle_range check (light_angle between 10 and 360),
  add column light_rotation smallint not null default 0
    constraint map_lights_light_rotation_range check (light_rotation between 0 and 359),
  add column light_sharpness smallint not null default 50
    constraint map_lights_light_sharpness_range check (light_sharpness between 0 and 100);
