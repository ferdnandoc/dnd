import { defineConfig } from '@playwright/test';
import { localStack } from './e2e/local';

// The addresses come from the local Supabase, never from .env.local, and the app is built with them:
// this suite cannot reach the production database. Start it first with `npx supabase start`.
const { url, anonKey } = localStack();
const PORT = 3100;

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/globalSetup.ts',
  // One table, one database: the tests share the campaign and run one at a time.
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  // The 3D dice need WebGL, and the machines that run this have no graphics card.
  use: { launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }, actionTimeout: 15_000, baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: {
    command: `npm run build && npm start -- -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    timeout: 240_000,
    reuseExistingServer: false,
    env: { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anonKey },
  },
});
