import { describe, expect, it } from 'vitest';
import { adventureSchema, bookSchema } from './schemas';
import {
  assetStoragePath,
  bookCompendiumLinks,
  buildRpcArgs,
  buildUploads,
  classifyMonster,
  compareVersions,
  describeDiff,
  describeWarning,
  describeInstallError,
  diffInstall,
  expandFog,
  gridMatchesAsset,
  monsterSlugs,
  numberedLabels,
  objectId,
  previewScenes,
  tokenObjectKey,
} from './install';
import { readTemplate } from './testFixtures';

const adventure = adventureSchema.parse(readTemplate('adventure.json'));
const book = bookSchema.parse(readTemplate('book.json'));
const CAMPAIGN = '00000000-0000-0000-0000-0000000000c1';

describe('expandFog', () => {
  it('expands rectangles inclusively, merges cells, drops repeats and sorts by column then row', () => {
    const cells = expandFog({ revealed_rects: [[1, 1, 2, 2]], revealed_cells: [[2, 2], [0, 5]] });
    expect(cells).toEqual([[0, 5], [1, 1], [1, 2], [2, 1], [2, 2]]);
  });
  it('matches the example scenes', () => {
    expect(expandFog(adventure.scenes[0].fog)).toHaveLength(30);
    expect(expandFog(adventure.scenes[1].fog)).toEqual([[0, 5], [0, 6]]);
  });
  it('is empty without rectangles or cells', () => {
    expect(expandFog({})).toEqual([]);
  });
});

describe('numberedLabels', () => {
  it('numbers copies and leaves a single label alone', () => {
    expect(numberedLabels('Rat', 1)).toEqual(['Rat']);
    expect(numberedLabels('Rat', 3)).toEqual(['Rat 1', 'Rat 2', 'Rat 3']);
  });
});

describe('storage paths and uploads', () => {
  const hash = 'a'.repeat(64);
  it('builds {campaign}/{slug}/{area}/{sha}.{ext}', () => {
    expect(assetStoragePath(CAMPAIGN, 'bk_x', 'map', hash, 'image/webp')).toBe(`${CAMPAIGN}/bk_x/table/${hash}.webp`);
    expect(assetStoragePath(CAMPAIGN, 'bk_x', 'handout', hash, 'image/jpeg')).toBe(`${CAMPAIGN}/bk_x/gm/${hash}.jpg`);
    expect(assetStoragePath(CAMPAIGN, 'bk_x', 'token', hash, 'image/png')).toBe(`${CAMPAIGN}/bk_x/table/${hash}.png`);
  });
  it('declares one upload per asset and the RPC arguments', () => {
    const hashes = new Map(adventure.assets.map((a, i) => [a.id, String(i).repeat(64)]));
    const uploads = buildUploads(adventure, CAMPAIGN, hashes);
    expect(uploads).toHaveLength(adventure.assets.length);
    expect(uploads.find((u) => u.id === 'handout-carta-abade')?.area).toBe('gm');
    expect(uploads.find((u) => u.id === 'map-capela')?.area).toBe('table');
    const args = buildRpcArgs(CAMPAIGN, adventure, book, uploads);
    expect(Object.keys(args)).toEqual(['p_campaign_id', 'p_adventure', 'p_book', 'p_assets']);
    expect(buildRpcArgs(CAMPAIGN, adventure, undefined, uploads).p_book).toBeNull();
  });
  it('refuses to build uploads with a missing hash', () => {
    expect(() => buildUploads(adventure, CAMPAIGN, new Map())).toThrow(/missing hash/);
  });
});

describe('monsters', () => {
  it('lists the distinct slugs with their copy counts, reinforcements included', () => {
    const slugs = monsterSlugs(adventure);
    expect(slugs.get('skeleton')).toBe(2);
    expect(slugs.get('giant-rat')).toBe(3);
    expect(slugs.get('zombie')).toBe(1);
    expect(slugs.has('priest-acolyte')).toBe(true);
  });
  it('classifies found, missing and pack not linked', () => {
    const monsters = new Map([
      ['skeleton', { slug: 'skeleton', pack_id: 'p-srd' }],
      ['bk_ghoul', { slug: 'bk_ghoul', pack_id: 'p-bk' }],
      ['bk_lich', { slug: 'bk_lich', pack_id: 'p-other' }],
    ]);
    const packs = new Map([
      ['p-srd', { id: 'p-srd', visibility: 'public' }],
      ['p-bk', { id: 'p-bk', visibility: 'campaigns' }],
      ['p-other', { id: 'p-other', visibility: 'campaigns' }],
    ]);
    const linked = new Set(['p-bk']);
    expect(classifyMonster('skeleton', monsters, packs, linked)).toBe('found');
    expect(classifyMonster('bk_ghoul', monsters, packs, linked)).toBe('found');
    expect(classifyMonster('bk_lich', monsters, packs, linked)).toBe('pack_not_linked');
    expect(classifyMonster('nope', monsters, packs, linked)).toBe('missing');
  });
});

describe('book links', () => {
  it('finds compendium links and skips package links', () => {
    const links = bookCompendiumLinks(book);
    expect(links.length).toBeGreaterThan(0);
    expect(links.every((l) => !['scene', 'encounter', 'section'].includes(l.kind))).toBe(true);
    expect(bookCompendiumLinks(undefined)).toEqual([]);
  });
});

describe('previewScenes', () => {
  it('summarises grid, fog and token visibility', () => {
    const [capela, cripta] = previewScenes(adventure);
    expect(capela).toMatchObject({ key: 'capela', isStart: true, grid: '20 x 15', cellSizePx: 70, revealedCells: 30, visibleTokens: 1, hiddenTokens: 2 });
    expect(cripta).toMatchObject({ key: 'cripta', isStart: false, grid: '15 x 12', revealedCells: 2, visibleTokens: 0, hiddenTokens: 5 });
  });
  it('checks the grid formula against the map asset', () => {
    expect(gridMatchesAsset(adventure, 'capela')).toBe(true);
    expect(gridMatchesAsset(adventure, 'cripta')).toBe(true);
    expect(gridMatchesAsset(adventure, 'unknown')).toBe(false);
  });
});

describe('diffInstall', () => {
  it('a first install creates everything', () => {
    const d = diffInstall(adventure, book, null);
    expect(d).toMatchObject({ reinstall: false, newScenes: 2, newTokens: 8, newEncounters: 1, alreadyScenes: 0, bookChange: 'new' });
    expect(describeDiff(d, book)).toEqual(['2 new scenes', '8 new tokens', '1 new encounter', 'Book 1.0.0 (6 sections)']);
  });
  it('the same package again creates nothing', () => {
    const objects = new Set<string>();
    for (const sc of adventure.scenes) {
      objects.add(objectId('scene', sc.key));
      for (const t of sc.tokens) for (let n = 1; n <= t.positions.length; n++) objects.add(objectId('token', tokenObjectKey(sc.key, t.key, n)));
    }
    for (const e of adventure.encounters ?? []) objects.add(objectId('encounter', e.key));
    const d = diffInstall(adventure, book, { version: '1.0.0', objects, deletedScenes: new Set(), bookVersion: '1.0.0' });
    expect(d).toMatchObject({ newScenes: 0, newTokens: 0, newEncounters: 0, alreadyScenes: 2, alreadyTokens: 8, bookChange: 'same' });
  });
  it('a new version adds only new keys, replaces the Book and reports scenes the GM deleted', () => {
    const objects = new Set([objectId('scene', 'capela'), objectId('scene', 'cripta'), objectId('token', tokenObjectKey('capela', 'irmao-tobias', 1))]);
    const d = diffInstall(adventure, book, { version: '0.9.0', objects, deletedScenes: new Set(['cripta']), bookVersion: '0.9.0' });
    expect(d.deletedScenes).toBe(1);
    expect(d.alreadyTokens).toBe(1);
    // the deleted scene's tokens are not counted as new: nothing is recreated
    expect(d.newTokens).toBe(2);
    expect(d.bookChange).toBe('replaced');
    const text = describeDiff(d, book);
    expect(text).toContain('1 scene deleted by you (not restored)');
    expect(text).toContain('Book 0.9.0 -> 1.0.0');
  });
});

describe('compareVersions and the downgrade warning', () => {
  it('compares as integers, not as text', () => {
    expect(compareVersions('1.9.0', '1.10.0')).toBeLessThan(0);
    expect(compareVersions('1.10.0', '1.9.0')).toBeGreaterThan(0);
    expect(compareVersions('2.0.0', '2.0.0')).toBe(0);
  });
  it('explains a downgrade', () => {
    expect(describeWarning({ code: 'version_downgrade', from: '1.10.0', to: '1.9.0' })).toContain('older (1.9.0)');
  });
});

describe('describeInstallError', () => {
  it('shows what the database says about the package', () => {
    expect(describeInstallError({ message: 'invalid adventure: scenes.0.grid.cols: must be 20' })).toContain('scenes.0.grid.cols: must be 20');
  });
  it('explains a refused game master check and leaves other errors generic', () => {
    expect(describeInstallError({ message: 'not the campaign dm' })).toMatch(/game master/);
    expect(describeInstallError({ message: 'connection reset' })).toBeNull();
    expect(describeInstallError(null)).toBeNull();
  });
});
