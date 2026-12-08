// Migration versions for supabase/migrations.
//
// Several migrations carry future dates (up to 20270102120000). The Supabase CLI names a new file
// after the current time, which would sort it BEFORE those, so CI would apply it out of order and
// `db push` would refuse it. `npm run migration:new <name>` uses nextMigrationVersion instead:
// the current UTC time, or one hour after the last existing version when that one is later.

const VERSION = /^\d{14}$/;
const FILE = /^(\d{14})_([a-z0-9]+(?:_[a-z0-9]+)*)\.sql$/;

function format(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return (
    d.getUTCFullYear() +
    p(d.getUTCMonth() + 1) +
    p(d.getUTCDate()) +
    p(d.getUTCHours()) +
    p(d.getUTCMinutes()) +
    p(d.getUTCSeconds())
  );
}

function parse(version: string): Date {
  return new Date(
    Date.UTC(
      Number(version.slice(0, 4)),
      Number(version.slice(4, 6)) - 1,
      Number(version.slice(6, 8)),
      Number(version.slice(8, 10)),
      Number(version.slice(10, 12)),
      Number(version.slice(12, 14)),
    ),
  );
}

export function nextMigrationVersion(existing: string[], now: Date = new Date()): string {
  const candidate = format(now);
  const last = existing.filter((v) => VERSION.test(v)).sort().at(-1);
  if (!last || candidate > last) return candidate;
  const next = parse(last);
  next.setUTCHours(next.getUTCHours() + 1, 0, 0);
  return format(next);
}

export function parseMigrationFile(file: string): { version: string; name: string } | null {
  const m = FILE.exec(file);
  return m ? { version: m[1], name: m[2] } : null;
}
