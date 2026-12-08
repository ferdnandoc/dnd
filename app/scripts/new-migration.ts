// Creates supabase/migrations/<version>_<name>.sql with a version that always sorts after the
// last existing one (see src/lib/migrationVersion.ts). Use it instead of `supabase migration new`.
//
//   npm run migration:new -- my_change_name
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { nextMigrationVersion, parseMigrationFile } from '../src/lib/migrationVersion';

const name = process.argv[2];
if (!name || !/^[a-z0-9]+(?:_[a-z0-9]+)*$/.test(name)) {
  console.error('Usage: npm run migration:new -- <snake_case_name>');
  process.exit(1);
}

const dir = join(__dirname, '..', 'supabase', 'migrations');
const versions = readdirSync(dir)
  .map((f) => parseMigrationFile(f)?.version)
  .filter((v): v is string => Boolean(v));
const file = join(dir, `${nextMigrationVersion(versions)}_${name}.sql`);
if (existsSync(file)) {
  console.error(`Already exists: ${file}`);
  process.exit(1);
}
writeFileSync(
  file,
  `-- ${name.replace(/_/g, ' ')}\n--\n-- What:\n-- Why:\n-- Rollback (run as postgres):\n\n`,
);
console.log(file);
