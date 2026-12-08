# Migrations

The files in `migrations/` are the source of truth. CI applies them in version order to a fresh
database and runs the pgTAP tests in `tests/`. Production is changed by hand, one file at a time,
after the pgTAP job is green and before the code that needs it is merged.

## Creating a migration

```bash
npm run migration:new -- my_change_name
```

Do not use `supabase migration new`. Several files carry future dates (up to `20270102120000`),
and the CLI names a new file after the current time, which would sort it before them. CI would
then apply it out of order and `supabase db push` would refuse it. `migration:new` uses the current
UTC time, or one hour after the last existing version while that one is still in the future
(`src/lib/migrationVersion.ts`). A Vitest guard fails if two files share a version or a name breaks
the `<14 digits>_<snake_case>.sql` pattern.

## Applying to production

The Supabase MCP tool `apply_migration` records the migration under its own timestamp, not the
file's version, so the history drifts from the files. After applying, fix the row it created:

```sql
update supabase_migrations.schema_migrations
   set version = '<file version>'
 where version = '<version apply_migration recorded>';
```

Then check that `list_migrations` shows the file version with the file name.

## History repair of 2026-12-08

Before this rule, the production history had 77 rows for 68 files, almost all under MCP versions.
`maintenance/2026-12-08-align-migration-history.sql` rewrites it to exactly one row per file
(metadata only, with a backup table and the rollback in its header).
