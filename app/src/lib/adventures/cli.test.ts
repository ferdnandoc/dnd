import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runCli } from './nodeLoader';
import { buildFiles, clone, readTemplate, templatePath, zipOf } from './testFixtures';

function cli(args: string[]) {
  const out: string[] = [];
  const err: string[] = [];
  const code = runCli(args, { out: (l) => out.push(l), err: (l) => err.push(l) });
  return { code, out: out.join('\n'), err: err.join('\n') };
}

const tmp = () => mkdtempSync(join(tmpdir(), 'dndmod-'));

describe('adventure:validate CLI', () => {
  it('exit 0 for the docs templates folder', () => {
    const r = cli([templatePath('')]);
    expect(r.code).toBe(0);
    expect(r.out).toContain('OK: 0 error(s)');
  });

  it('exit 0 for a valid .dndmod', () => {
    const f = join(tmp(), 'ok.dndmod');
    writeFileSync(f, zipOf(buildFiles(readTemplate('adventure.json'), readTemplate('book.json'))));
    const r = cli([f]);
    expect(r.code).toBe(0);
  });

  it('exit 1 for a grid mismatch (cross check)', () => {
    const a = clone(readTemplate('adventure.json'));
    a.scenes[1].grid.cols = 3;
    const f = join(tmp(), 'grid.dndmod');
    writeFileSync(f, zipOf(buildFiles(a, readTemplate('book.json'))));
    const r = cli([f]);
    expect(r.code).toBe(1);
    expect(r.out).toContain('scenes[1].grid.cols');
  });

  it('exit 1 with field path and code for an invalid package, in en and pt', () => {
    const a = clone(readTemplate('adventure.json'));
    a.scenes[0].tokens[1].hp = 20;
    const f = join(tmp(), 'bad.dndmod');
    writeFileSync(f, zipOf(buildFiles(a, readTemplate('book.json'))));
    const en = cli([f]);
    expect(en.code).toBe(1);
    expect(en.out).toContain('ERROR adventure.json scenes[0].tokens[1]');
    expect(en.out).toContain('FAILED');
    const pt = cli([f, '--lang', 'pt']);
    expect(pt.out).toContain('PV, CA e iniciativa');
    const json = JSON.parse(cli([f, '--json']).out);
    expect(json.ok).toBe(false);
    expect(json.issues[0].path).toBeTruthy();
  });

  it('exit 2 for unreadable input and bad usage', () => {
    expect(cli([join(tmp(), 'nope.dndmod')]).code).toBe(2);
    const f = join(tmp(), 'junk.dndmod');
    writeFileSync(f, 'not a zip');
    expect(cli([f]).code).toBe(2);
    expect(cli([]).code).toBe(2);
    expect(cli(['a', '--wat']).code).toBe(2);
  });
});

describe('adventure:validate --compendium-slugs', () => {
  const pack = () => {
    const a = clone(readTemplate('adventure.json'));
    const f = join(tmp(), 'p.dndmod');
    writeFileSync(f, zipOf(buildFiles(a, readTemplate('book.json'))));
    return f;
  };
  const slugs = (v: unknown) => {
    const f = join(tmp(), 'slugs.json');
    writeFileSync(f, JSON.stringify(v));
    return f;
  };

  it('reports missing slugs by category, offline, without changing the exit code', () => {
    const r = cli([pack(), '--compendium-slugs', slugs({ monster: ['skeleton', 'zombie'], item: ['srd_crowbar'] })]);
    expect(r.code).toBe(0);
    expect(r.out).toContain('COMPENDIUM:');
    expect(r.out).toContain('monster ghoul');
    expect(r.out).toContain('item potion-of-healing');
    expect(r.out).not.toContain('monster skeleton');
    const j = JSON.parse(cli([pack(), '--json', '--compendium-slugs', slugs({ monster: ['skeleton'] })]).out);
    expect(j.compendium.missing.map((m: any) => m.slug)).toContain('ghoul');
    expect(j.compendium.unchecked).toContain('item');
  });

  it('confirms when nothing is missing and exits 2 on a bad file', () => {
    const all = slugs({ monster: ['skeleton', 'ghoul', 'giant-rat', 'priest-acolyte', 'zombie'], item: ['srd_crowbar', 'potion-of-healing', 'srd_lantern-hooded'] });
    expect(cli([pack(), '--compendium-slugs', all]).out).toContain('COMPENDIUM: all');
    expect(cli([pack(), '--compendium-slugs', slugs([1])]).code).toBe(2);
    expect(cli([pack(), '--compendium-slugs', join(tmp(), 'nope.json')]).code).toBe(2);
    expect(cli([pack(), '--compendium-slugs']).code).toBe(2);
  });
});
