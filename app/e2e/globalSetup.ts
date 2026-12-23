import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

/** Every run starts from the same campaign. */
export default function globalSetup() {
  execFileSync('npx', ['tsx', join(__dirname, 'seed.ts')], { cwd: join(__dirname, '..'), stdio: 'inherit' });
}
