import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import {
  type MissingReport,
  buildMissingReport,
  collectCompendiumRefs,
  describeUses,
  formatMissingList,
  offlineStatus,
  parseKnownSlugs,
} from './compendiumRefs';
import { type Issue, type Lang, formatIssue } from './messages';
import { type ValidationResult, validatePackage } from './validate';
import { LIMITS, type PackageFiles, readDndmod } from './zip';

/** Node-only helpers for the CLI and tests (the browser uses readDndmod directly). */

export class UnreadableInputError extends Error {}

export interface LoadedPackage {
  files: PackageFiles;
  issues: Issue[];
  /** True for a .dndmod, false for a folder (extra top-level files are ignored in folders). */
  strictFiles: boolean;
}

function walk(dir: string, out: string[]): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.isFile()) out.push(full);
  }
}

export function loadPackage(input: string): LoadedPackage {
  let st;
  try {
    st = statSync(input);
  } catch {
    throw new UnreadableInputError(`cannot read ${input}`);
  }
  if (st.isDirectory()) {
    const files: PackageFiles = new Map();
    for (const name of ['adventure.json', 'book.json']) {
      try {
        files.set(name, new Uint8Array(readFileSync(join(input, name))));
      } catch {
        /* absent: reported by validatePackage */
      }
    }
    const imagesDir = join(input, 'images');
    try {
      const all: string[] = [];
      walk(imagesDir, all);
      for (const f of all) {
        const name = relative(input, f).split(sep).join('/');
        files.set(name, new Uint8Array(readFileSync(f)));
      }
    } catch {
      /* no images folder */
    }
    return { files, issues: [], strictFiles: false };
  }
  if (st.size > LIMITS.packageBytes) {
    throw new UnreadableInputError(`${input} is over ${LIMITS.packageBytes} bytes`);
  }
  try {
    const { files, issues } = readDndmod(new Uint8Array(readFileSync(input)));
    return { files, issues, strictFiles: true };
  } catch (e) {
    throw new UnreadableInputError(`${input} is not a readable zip: ${e instanceof Error ? e.message : e}`);
  }
}

export function validatePath(input: string): ValidationResult {
  const loaded = loadPackage(input);
  const r = validatePackage(loaded.files, { strictFiles: loaded.strictFiles });
  const issues = [...loaded.issues, ...r.issues];
  return {
    ...r,
    issues,
    errors: issues.filter((i) => i.severity === 'error'),
    warnings: issues.filter((i) => i.severity === 'warning'),
  };
}

export interface CliIo {
  out: (line: string) => void;
  err: (line: string) => void;
}

/** Returns the process exit code: 0 ok, 1 validation errors, 2 unreadable input or bad usage. */
export function runCli(argv: string[], io: CliIo): number {
  let lang: Lang = 'en';
  let json = false;
  let showWarnings = true;
  let slugsFile: string | null = null;
  const inputs: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') json = true;
    else if (a === '--no-warnings') showWarnings = false;
    else if (a === '--compendium-slugs') {
      const v = argv[++i];
      if (!v || v.startsWith('--')) {
        io.err('--compendium-slugs expects a .json file');
        return 2;
      }
      slugsFile = v;
    } else if (a === '--lang') {
      const v = argv[++i];
      if (v !== 'en' && v !== 'pt') {
        io.err('--lang expects "en" or "pt"');
        return 2;
      }
      lang = v;
    } else if (a.startsWith('--')) {
      io.err(`unknown option ${a}`);
      return 2;
    } else inputs.push(a);
  }
  if (inputs.length !== 1) {
    io.err('Usage: npm run adventure:validate -- <file.dndmod | folder> [--lang en|pt] [--json] [--no-warnings] [--compendium-slugs slugs.json]');
    return 2;
  }
  let result: ValidationResult;
  try {
    result = validatePath(inputs[0]);
  } catch (e) {
    io.err(`ERROR ${e instanceof Error ? e.message : String(e)}`);
    return 2;
  }
  let compendium: MissingReport | null = null;
  if (slugsFile !== null) {
    let parsed;
    try {
      parsed = parseKnownSlugs(JSON.parse(readFileSync(slugsFile, 'utf-8')));
    } catch (e) {
      io.err(`ERROR cannot read ${slugsFile}: ${e instanceof Error ? e.message : String(e)}`);
      return 2;
    }
    if ('error' in parsed) {
      io.err(`ERROR ${slugsFile}: ${parsed.error}`);
      return 2;
    }
    if (result.adventure) {
      compendium = buildMissingReport(collectCompendiumRefs(result.adventure, result.book), offlineStatus(parsed.known));
    }
  }
  const shown = showWarnings ? result.issues : result.errors;
  if (json) {
    io.out(
      JSON.stringify(
        {
          ok: result.errors.length === 0,
          errors: result.errors.length,
          warnings: result.warnings.length,
          issues: shown.map((i) => ({ ...i, message: formatIssue(i, lang) })),
          ...(compendium ? { compendium: { checked: compendium.total, missing: compendium.missing, unchecked: compendium.unchecked } } : {}),
        },
        null,
        2,
      ),
    );
  } else {
    for (const i of shown) io.out(formatIssue(i, lang));
    if (compendium) {
      if (compendium.missing.length === 0) {
        io.out(`COMPENDIUM: all checked slugs are in the list${compendium.unchecked.length ? ` (not checked: ${compendium.unchecked.join(', ')})` : ''}`);
      } else {
        io.out(`COMPENDIUM: ${compendium.missing.length} of ${compendium.total} referenced slug(s) are not in ${slugsFile}`);
        for (const m of compendium.missing) io.out(`  ${m.kind} ${m.slug}  <- ${describeUses(m.uses, 3)}`);
        io.out('');
        io.out(formatMissingList(compendium.missing));
        if (compendium.unchecked.length) io.out(`(not checked, absent from the list: ${compendium.unchecked.join(', ')})`);
      }
    }
    const summary = `${result.errors.length} error(s), ${result.warnings.length} warning(s)`;
    io.out(result.errors.length === 0 ? `OK: ${summary}` : `FAILED: ${summary}`);
  }
  return result.errors.length === 0 ? 0 : 1;
}


