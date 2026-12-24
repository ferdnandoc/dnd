import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { zipSync } from 'fflate';
import { drawSceneMap } from './drawMap';
import { type Lang, formatIssue } from './messages';
import { type CliIo, loadPackage } from './nodeLoader';
import { validatePackage } from './validate';

/** Node only: `npm run adventure:pack`. Turns a folder into a .dndmod that the installer accepts. */

const USAGE = 'Usage: npm run adventure:pack -- <folder> <file.dndmod> [--draw-maps] [--lang en|pt]';

/** Returns the process exit code: 0 packed, 1 validation errors (nothing written), 2 bad usage or unreadable input. */
export function runPackCli(argv: string[], io: CliIo): number {
  let draw = false;
  let lang: Lang = 'en';
  const inputs: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--draw-maps') draw = true;
    else if (a === '--lang' && (argv[i + 1] === 'en' || argv[i + 1] === 'pt')) lang = argv[++i] as Lang;
    else if (a.startsWith('--')) {
      io.err(USAGE);
      return 2;
    } else inputs.push(a);
  }
  const [folder, target] = inputs;
  if (inputs.length !== 2 || !/\.dndmod$/.test(target)) {
    io.err(USAGE);
    return 2;
  }
  if (!existsSync(folder) || !statSync(folder).isDirectory()) {
    io.err(`ERROR ${folder} is not a folder`);
    return 2;
  }

  const { files } = loadPackage(folder);
  if (draw) {
    // Only what the JSON describes well can be drawn: with errors, stop before writing any image.
    const { adventure } = validatePackage(files, { checkImages: false });
    for (const scene of adventure?.scenes ?? []) {
      const asset = adventure!.assets.find((a) => a.id === scene.map.asset);
      if (!asset || files.has(asset.path)) continue;
      if (asset.media_type !== 'image/png') {
        io.err(`ERROR ${asset.path}: a map can only be drawn as .png with media_type image/png`);
        return 1;
      }
      const bytes = drawSceneMap(scene, asset.width, asset.height);
      const path = join(folder, asset.path);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, bytes);
      files.set(asset.path, bytes);
      io.out(`DRAWN ${asset.path} (${asset.width}x${asset.height})`);
    }
  }

  const result = validatePackage(files);
  for (const i of result.issues) io.out(formatIssue(i, lang));
  const summary = `${result.errors.length} error(s), ${result.warnings.length} warning(s)`;
  if (result.errors.length > 0) {
    io.out(`FAILED: ${summary}. Nothing was packed.`);
    return 1;
  }
  // Images are already compressed. A fixed date makes the same folder give the same file.
  writeFileSync(target, zipSync(Object.fromEntries(files), { level: 6, mtime: '2020-01-01T00:00:00Z' }));
  io.out(`OK: ${summary}. Wrote ${target}`);
  return 0;
}
