import { createServerClient } from '@supabase/ssr';
import type { Browser, BrowserContext } from '@playwright/test';
import { PASSWORD } from './ids';
import { localStack } from './local';

/** A signed-in browser context, without the 3D dice (they wait for `reducedMotion: 'no-preference'`). The site only has the Google button, so the session cookies are made here. */
export async function signedIn(browser: Browser, email: string, baseURL: string, options: Parameters<Browser['newContext']>[0] = {}): Promise<BrowserContext> {
  const { url, anonKey } = localStack();
  const jar = new Map<string, string>();
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  });
  const { error } = await supabase.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  const context = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', ...options });
  await context.addCookies([...jar].map(([name, value]) => ({ name, value, url: baseURL })));
  return context;
}
