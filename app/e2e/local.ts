import { execFileSync } from 'node:child_process';

/**
 * The local Supabase stack, read from the CLI. Everything in this folder writes test data with the
 * service key, so it refuses any address that is not this machine.
 */
export type LocalStack = { url: string; anonKey: string; serviceKey: string; dbUrl: string };

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

export function assertLocal(url: string): void {
  if (!LOCAL_HOSTS.has(new URL(url).hostname)) throw new Error(`Refusing to touch ${new URL(url).hostname}: these tests only run on a local Supabase.`);
}

export function localStack(): LocalStack {
  const raw = execFileSync('npx', ['--yes', 'supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const s = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)) as Record<string, string>;
  assertLocal(s.API_URL);
  assertLocal(s.DB_URL.replace(/^postgresql:/, 'http:'));
  return { url: s.API_URL, anonKey: s.ANON_KEY, serviceKey: s.SERVICE_ROLE_KEY, dbUrl: s.DB_URL };
}
