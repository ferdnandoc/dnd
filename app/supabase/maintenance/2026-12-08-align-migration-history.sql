-- One-off repair, 2026-12-08: align supabase_migrations.schema_migrations in production with
-- the files in supabase/migrations. Metadata only: no table, function or policy changes.
--
-- Why: production migrations were applied with the MCP apply_migration tool, which records its own
-- timestamp. On 2026-12-08 the history had 77 rows for 68 files: only 14 rows carry a file version,
-- 63 carry an MCP version that matches no file (10 of the most recent ones are also recorded under
-- the file version), and 54 files have no row. 20261113130000_characters_drop_manual_bonuses was never
-- recorded under any version, but its columns are gone. The schema itself matches the files.
--
-- Rollback: the old rows are copied to supabase_migrations.schema_migrations_backup_20261208.
--   begin; delete from supabase_migrations.schema_migrations;
--   insert into supabase_migrations.schema_migrations select * from supabase_migrations.schema_migrations_backup_20261208;
--   commit;

begin;

create table supabase_migrations.schema_migrations_backup_20261208 as
  select * from supabase_migrations.schema_migrations;

create temp table wanted (version text primary key, name text not null) on commit drop;
insert into wanted (version, name) values
  ('20260916144107', 'core_profiles_campaigns'),
  ('20260916144119', 'vtt_maps_tokens'),
  ('20260916144133', 'vtt_storage_buckets'),
  ('20260916144153', 'harden_security_definer_functions'),
  ('20260916150000', 'maps_grid_offset'),
  ('20260916161500', 'enable_realtime_maps_tokens'),
  ('20260916164000', 'characters'),
  ('20260916164500', 'tokens_gm_only_layer'),
  ('20260916174500', 'characters_dnd_format'),
  ('20260916180000', 'admin_compendium_sources'),
  ('20260916190000', 'compendium_monsters_spells_items'),
  ('20260916190500', 'tokens_dnd_size_rules'),
  ('20260916190600', 'harden_token_size_functions'),
  ('20261112120000', 'chat_messages'),
  ('20261113120000', 'characters_smart_sheet'),
  ('20261113130000', 'characters_drop_manual_bonuses'),
  ('20261113140000', 'characters_campaign_immutable'),
  ('20261115120000', 'compendium_items_dedupe'),
  ('20261115130000', 'character_spells_items_slots'),
  ('20261115140000', 'characters_drop_armor_class'),
  ('20261130120000', 'tokens_owner_can_delete'),
  ('20261201120000', 'combat_encounters'),
  ('20261201130000', 'combat_add_monsters'),
  ('20261201140000', 'tokens_fog_rls'),
  ('20261210120000', 'compendium_packs_entries'),
  ('20261210130000', 'compendium_token_pack_guard'),
  ('20261210140000', 'compendium_search_indexes'),
  ('20261215120000', 'invite_only_access'),
  ('20261216120000', 'usernames'),
  ('20261216130000', 'hide_profile_emails'),
  ('20261220120000', 'vision_senses_columns'),
  ('20261220121000', 'vision_senses_sync'),
  ('20261221120000', 'adventures_install'),
  ('20261222120000', 'adventure_library'),
  ('20261223120000', 'character_library'),
  ('20261224120000', 'compendium_dm_visibility'),
  ('20261225120000', 'admin_carlapari'),
  ('20261225120100', 'vision_lights'),
  ('20261227120000', 'combat_targeted_attacks'),
  ('20261228120000', 'rests_resources'),
  ('20261228130000', 'concentration'),
  ('20261228140000', 'journal_tables'),
  ('20261228150100', 'token_move_requests'),
  ('20261229120000', 'compendium_player_categories'),
  ('20261230120000', 'maps_default_dynamic_vision'),
  ('20261230130000', 'token_rotation'),
  ('20261230140000', 'token_vision_angle'),
  ('20261231120000', 'character_macros'),
  ('20261231130000', 'targeted_spells'),
  ('20261231140000', 'map_walls'),
  ('20261231150000', 'sheet_basics'),
  ('20261231160000', 'walls_move_guard'),
  ('20261231170000', 'combat_own_initiative'),
  ('20261231180000', 'start_adventure_encounter'),
  ('20261231190000', 'prepared_encounters'),
  ('20261231200000', 'prepared_start'),
  ('20261231210000', 'spell_area_concentration'),
  ('20261231220000', 'vision_light_options'),
  ('20261231230000', 'combat_declare_cast'),
  ('20261231250000', 'hardening_move_initiative'),
  ('20261231260000', 'map_light_options'),
  ('20261231270000', 'spell_auto_hit'),
  ('20261231280000', 'combat_heal'),
  ('20261231290000', 'recurring_damage'),
  ('20261231300000', 'copy_character'),
  ('20261231310000', 'map_folders_overlays'),
  ('20261231320000', 'crit_min'),
  ('20270102120000', 'combat_health_bands_six');

-- keep the statements already recorded under the file version, drop every version without a file
delete from supabase_migrations.schema_migrations m
  where not exists (select 1 from wanted w where w.version = m.version);

insert into supabase_migrations.schema_migrations (version, name, statements)
  select w.version, w.name, '{}'::text[] from wanted w
  where not exists (select 1 from supabase_migrations.schema_migrations m where m.version = w.version);

-- must be 68 and 0
select count(*) as rows_after from supabase_migrations.schema_migrations;
select count(*) as missing from wanted w
  where not exists (select 1 from supabase_migrations.schema_migrations m where m.version = w.version);

commit;
