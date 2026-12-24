import { mkdtempSync, cpSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import { describe, expect, it } from 'vitest';
import { SOUND_THEMES } from '../soundThemes';
import { buildMissingReport, collectCompendiumRefs, offlineStatus, parseKnownSlugs } from './compendiumRefs';
import { readImageInfo } from './imageInfo';
import { type Issue } from './messages';
import { previewScenes } from './install';
import { runPackCli } from './packCli';
import { adventureSchema } from './schemas';
import { doorProblems, reachableCells, wallSegments } from './sceneGeometry';
import { parseTokenNotes } from './sceneGm';
import { buildFiles, clone, readTemplate, templatePath } from './testFixtures';
import { validatePackage } from './validate';
import { readDndmod } from './zip';

/** docs/adventure-templates/exemplo-completo: walls, doors, windows, lights, notes and sound themes. */
const adv = () => clone(readTemplate('exemplo-completo/adventure.json'));
const book = () => clone(readTemplate('exemplo-completo/book.json'));
const ajv = new Ajv2020({ strict: false, allErrors: true }).compile(readTemplate('adventure.schema.json'));

function run(mutate: (a: any) => void = () => {}) {
  const a = adv();
  mutate(a);
  return validatePackage(buildFiles(a, book()));
}
const codes = (issues: Issue[]) => issues.map((i) => `${i.code} ${i.path}`);

describe('the full example', () => {
  it('is valid without warnings, for the validator and for the JSON Schema', () => {
    expect(codes(run().issues)).toEqual([]);
    expect(ajv(adv()), JSON.stringify(ajv.errors)).toBe(true);
  });

  it('uses only entries of the SRD list', () => {
    const known = parseKnownSlugs(readTemplate('srd-slugs.json'));
    if ('error' in known) throw new Error(known.error);
    const a = adventureSchema.parse(adv());
    const report = buildMissingReport(collectCompendiumRefs(a, book()), offlineStatus(known.known));
    expect(report.missing).toEqual([]);
    expect(report.unchecked).toEqual([]);
  });

  it('the preview counts segments by kind', () => {
    expect(previewScenes(adventureSchema.parse(adv()))[0]).toMatchObject({ walls: 33, doors: 4, windows: 1, lights: 4, ambient: 'dark' });
  });
});

describe('the lists for authors', () => {
  const guide = readFileSync(templatePath('README.md'), 'utf-8') + readFileSync(templatePath('GUIA-PARA-MODELOS.md'), 'utf-8');
  it('name every sound theme', () => {
    for (const t of SOUND_THEMES) expect(guide).toContain(`\`${t.key}\``);
  });
  it('the monster table and the slug list agree', () => {
    const table = [...readFileSync(templatePath('monstros-srd.md'), 'utf-8').matchAll(/^\| [\d/]+ \| `([^`]+)`/gm)].map((m) => m[1]);
    expect(table.sort()).toEqual([...readTemplate('srd-slugs.json').monster].sort());
  });
});

describe('walls and lights: refused by the validator and by the JSON Schema', () => {
  const bad: Record<string, (s: any) => void> = {
    'one point': (s) => (s.walls[1].points = [[1, 1]]),
    'unknown kind': (s) => (s.walls[1].kind = 'gate'),
    'a door with three points': (s) => s.walls[7].points.push([5, 10]),
    'open on a wall': (s) => (s.walls[1].open = true),
    'secret on a window': (s) => (s.walls[11].secret = true),
    'a point with three numbers': (s) => (s.walls[1].points[0] = [6, 12, 0]),
    'a light without a cell': (s) => delete s.lights[0].cell,
    'a light in pixels': (s) => (s.lights[0].cell = [70.5, 3]),
    'darkness with dim light': (s) => (s.lights[3].dim_ft = 5),
    'a cone of zero degrees': (s) => (s.lights[2].angle = 0),
    'a long light note': (s) => (s.lights[0].note = 'x'.repeat(61)),
    'a token light without bright_ft': (s) => delete s.tokens[2].light.bright_ft,
    'a sound theme that is not a key': (s) => (s.sound_theme = 'Dark Cave'),
  };
  for (const [name, mutate] of Object.entries(bad)) {
    it(name, () => {
      expect(run((a) => mutate(a.scenes[0])).errors.length).toBeGreaterThan(0);
      const a = adv();
      mutate(a.scenes[0]);
      expect(ajv(a)).toBe(false);
    });
  }
});

describe('walls and lights: checks between fields', () => {
  const S = 'scenes[0]';
  const cases: [string, (s: any, a: any) => void, string][] = [
    ['a repeated point', (s) => (s.walls[1].points = [[1, 1], [1, 1]]), `z_custom ${S}.walls[1].points[1]`],
    ['a point outside', (s) => (s.walls[1].points[1] = [25, 12]), `point_out_of_grid ${S}.walls[1].points[1]`],
    ['a light outside', (s) => (s.lights[0].cell = [24, 0]), `out_of_grid ${S}.lights[0].cell`],
    ['a light that lights nothing', (s) => Object.assign(s.lights[0], { bright_ft: 0, dim_ft: 0 }), `z_custom ${S}.lights[0].bright_ft`],
    ['too many segments', (s) => s.walls.push(...Array.from({ length: 480 }, () => ({ points: [[0, 0], [1, 0]] }))), `limit_exceeded ${S}.walls`],
    ['an unknown sound theme', (_s, a) => (a.encounters[1].sound_theme = 'jazz'), 'sound_theme_unknown encounters[1].sound_theme'],
    ['a door over an uncut wall', (s) => (s.walls[4].points[0] = [19, 11]), `door_over_wall ${S}.walls[10]`],
    ['a door with a loose end', (s) => (s.walls[7].points = [[3, 10], [3.5, 9.5]]), `door_detached ${S}.walls[7]`],
    ['a sealed room', (s) => delete s.walls[7].kind, `unreachable ${S}.tokens[0].positions[0]`],
    [
      'a dark scene without light',
      (s) => {
        s.lights = [s.lights[3]];
        delete s.tokens[2].light;
      },
      `dark_without_light ${S}.lighting.ambient`,
    ],
  ];
  for (const [name, mutate, code] of cases) {
    it(name, () => expect(codes(run((a) => mutate(a.scenes[0], a)).issues)).toContain(code));
  }

  it('a door may end on the edge of the map', () => {
    const segs = wallSegments([{ points: [[0, 1], [0, 2]], kind: 'door' }]);
    expect(doorProblems(segs, 5, 5)).toEqual([]);
  });

  it('reachableCells goes through doors and windows, not through walls', () => {
    const wall = { points: [[1, 0], [1, 2]] as [number, number][] };
    expect([...reachableCells(wallSegments([wall]), 2, 2, [[0, 0]])]).toEqual([1, 0, 1, 0]);
    expect([...reachableCells(wallSegments([{ ...wall, kind: 'window' }]), 2, 2, [[0, 0]])]).toEqual([1, 1, 1, 1]);
  });
});

describe('adventure:pack', () => {
  function pack(args: string[] = [], edit: (dir: string) => void = () => {}) {
    const dir = mkdtempSync(join(tmpdir(), 'pack-'));
    cpSync(templatePath('exemplo-completo'), dir, { recursive: true });
    edit(dir);
    const out: string[] = [];
    const target = join(dir, 'a.dndmod');
    const code = runPackCli([dir, target, ...args], { out: (l) => out.push(l), err: (l) => out.push(l) });
    return { code, target, out: out.join('\n') };
  }

  it('draws the missing maps at the declared size and writes a package that installs', () => {
    const { code, target, out } = pack(['--draw-maps']);
    expect(out).toContain('DRAWN images/maps/galerias.png (1680x1120)');
    expect(code).toBe(0);
    const { files, issues } = readDndmod(new Uint8Array(readFileSync(target)));
    expect(issues).toEqual([]);
    expect(validatePackage(files).issues).toEqual([]);
    expect(readImageInfo(files.get('images/maps/salao.png')!)).toMatchObject({ width: 1260, height: 980, mediaType: 'image/png' });
  });

  it('without the images and without --draw-maps it writes nothing', () => {
    const { code, target, out } = pack();
    expect(code).toBe(1);
    expect(out).toContain('Nothing was packed');
    expect(() => readFileSync(target)).toThrow();
  });

  it('never replaces a map the author made', () => {
    const { out } = pack(['--draw-maps'], (dir) => {
      const a = adv();
      a.assets[0].path = 'images/maps/pronto.png';
      writeFileSync(join(dir, 'adventure.json'), JSON.stringify(a));
      cpSync(templatePath('exemplo-completo'), join(dir, 'images/maps'), { recursive: true });
      writeFileSync(join(dir, 'images/maps/pronto.png'), 'mine');
    });
    expect(out).not.toContain('DRAWN images/maps/pronto.png');
  });

  it('explains the usage', () => {
    expect(runPackCli(['only-one'], { out: () => {}, err: () => {} })).toBe(2);
  });
});

it('parseTokenNotes keeps only tokens with a note', () => {
  expect(parseTokenNotes([{ target_id: 'a', gm_data: { gm_note: 'hi' } }, { target_id: 'b', gm_data: {} }, { target_id: 'c', gm_data: null }])).toEqual({ a: 'hi' });
});
