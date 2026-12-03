-- New maps start in dynamic vision, so a character sees only in a radius (light or senses) and the
-- cells the game master revealed stay as dimmed memory. Existing maps keep their current mode.
-- ambient_light still defaults to 'bright': a daylight map shows everything, a 'dark' one shows only
-- what lights and senses reach. The game master changes it per map in the map settings.
--
-- ROLLBACK (a new migration <ts>_revert_maps_default_dynamic_vision.sql):
--   alter table public.maps alter column vision_mode set default 'manual';

alter table public.maps alter column vision_mode set default 'dynamic';
