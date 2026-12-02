import Ajv2020 from 'ajv/dist/2020';
import { describe, expect, it } from 'vitest';
import { readImageInfo } from './imageInfo';
import { type Issue, describe as describeIssue, formatIssue } from './messages';
import { adventureSchema, bookSchema } from './schemas';
import { buildFiles, clone, enc, fakeJpeg, fakePng, fakeWebp, readTemplate, zipOf } from './testFixtures';
import { slugPrefix, validatePackage } from './validate';
import { readDndmod } from './zip';

const adv = () => clone(readTemplate('adventure.json'));
const bk = () => clone(readTemplate('book.json'));

function run(mutate?: (a: any, b: any) => void, extra: Record<string, Uint8Array> = {}) {
  const a = adv();
  const b = bk();
  mutate?.(a, b);
  return validatePackage(buildFiles(a, b, extra));
}
const has = (issues: Issue[], code: string, path?: string) =>
  issues.some((i) => i.code === code && (path === undefined || i.path === path));

describe('docs templates', () => {
  it('the example package is valid (no errors, no warnings)', () => {
    const r = run();
    expect(r.errors.map((i) => formatIssue(i))).toEqual([]);
    expect(r.warnings.map((i) => formatIssue(i))).toEqual([]);
    expect(r.adventure?.scenes).toHaveLength(2);
    expect(r.book?.sections).toHaveLength(6);
  });

  it('the example survives a zip round trip', () => {
    const { files, issues } = readDndmod(zipOf(buildFiles(adv(), bk())));
    expect(issues).toEqual([]);
    expect(validatePackage(files).errors).toEqual([]);
  });

  it('has no dual-map or hex fields', () => {
    const text = JSON.stringify(readTemplate('adventure.json')) + JSON.stringify(readTemplate('adventure.schema.json'));
    expect(text).not.toMatch(/gm_asset|gm-map|hex/i);
  });

  it('JSON Schemas and zod agree on the example and on rejected mutations', () => {
    const ajv = new Ajv2020({ strict: false, allErrors: true });
    const vAdv = ajv.compile(readTemplate('adventure.schema.json'));
    const vBook = ajv.compile(readTemplate('book.schema.json'));
    expect(vAdv(adv())).toBe(true);
    expect(vBook(bk())).toBe(true);
    const advMutations: Array<(a: any) => void> = [
      (a) => (a.scenes[0].tokens[0].hp = 7),
      (a) => (a.scenes[0].tokens[0].kind = 'Monster'),
      (a) => (a.adventure.edition = 2024),
      (a) => (a.adventure.slug = 'cripta-do-sino'),
      (a) => (a.scenes[0].grid.type = 'hex'),
      (a) => (a.scenes[0].map.gm_asset = 'x'),
      (a) => (a.assets[0].use = 'gm-map'),
      (a) => delete a.scenes[1].tokens[0].monster_slug,
      (a) => (a.scenes[1].tokens[2].monster_slug = 'bk_x'),
      (a) => (a.scenes[0].tokens[0].positions[0] = [1, 2, 3]),
      (a) => (a.scenes[0].tokens[0].label = ' Esqueleto'),
      (a) => (a.extra = 1),
    ];
    for (const m of advMutations) {
      const a = adv();
      m(a);
      expect(vAdv(a), JSON.stringify(vAdv.errors)).toBe(false);
      expect(adventureSchema.safeParse(a).success).toBe(false);
    }
    const bookMutations: Array<(b: any) => void> = [
      (b) => (b.sections[0].blocks[0].type = 'quote'),
      (b) => (b.sections[0].level = 4),
      (b) => (b.sections[0].blocks[0].shareable = true),
      (b) => delete b.sections[3].blocks[1].md && delete b.sections[3].blocks[1].asset,
      (b) => (b.book.slug = 'sem-prefixo'),
    ];
    for (const m of bookMutations) {
      const b = bk();
      m(b);
      expect(vBook(b), JSON.stringify(vBook.errors)).toBe(false);
      expect(bookSchema.safeParse(b).success).toBe(false);
    }
  });
});

describe('schema errors with readable paths', () => {
  it('rejects monster HP in a token and says why', () => {
    const r = run((a) => {
      a.scenes[0].tokens[1].hp = 22;
      a.scenes[0].tokens[1].armor_class = 13;
    });
    expect(has(r.errors, 'forbidden_stat_field', 'scenes[0].tokens[1]')).toBe(true);
    expect(formatIssue(r.errors[0])).toContain('scenes[0].tokens[1]');
    expect(describeIssue(r.errors[0], 'pt')).toContain('PV');
  });

  it('rejects HP inside encounter reinforcements', () => {
    const r = run((a) => (a.encounters[0].reinforcements[0].hit_points = 20));
    expect(has(r.errors, 'forbidden_stat_field', 'encounters[0].reinforcements[0]')).toBe(true);
  });

  it('rejects a hex grid', () => {
    const r = run((a) => (a.scenes[0].grid.type = 'hex'));
    expect(has(r.errors, 'z_custom', 'scenes[0].grid.type')).toBe(true);
    expect(describeIssue(r.errors[0])).toContain('hexagonal');
  });

  it('rejects the removed dual-map fields', () => {
    const r = run((a) => (a.scenes[1].map.gm_asset = 'map-cripta-gm'));
    expect(has(r.errors, 'z_unrecognized_keys', 'scenes[1].map')).toBe(true);
    const r2 = run((a) => (a.assets[0].use = 'gm-map'));
    expect(has(r2.errors, 'z_invalid_enum', 'assets[0].use')).toBe(true);
  });

  it.each([
    ['enum case', (a: any) => (a.scenes[0].tokens[0].kind = 'Monster'), 'z_invalid_enum', 'scenes[0].tokens[0].kind'],
    ['edition as number', (a: any) => (a.adventure.edition = 2024), 'z_invalid_type', 'adventure.edition'],
    ['slug without prefix', (a: any) => (a.adventure.slug = 'cripta-do-sino'), 'z_custom', 'adventure.slug'],
    ['monster name instead of slug', (a: any) => (a.scenes[0].tokens[1].monster_slug = 'Goblin'), 'z_custom', 'scenes[0].tokens[1].monster_slug'],
    ['size missing without slug', (a: any) => delete a.scenes[1].tokens[2].size, 'z_custom', 'scenes[1].tokens[2].size'],
    ['custom with slug', (a: any) => (a.scenes[1].tokens[2].monster_slug = 'bk_x'), 'z_custom', 'scenes[1].tokens[2].monster_slug'],
    ['3D position', (a: any) => (a.scenes[0].tokens[0].positions[0] = [1, 2, 3]), 'z_too_big', 'scenes[0].tokens[0].positions[0]'],
    ['object position', (a: any) => (a.scenes[0].tokens[0].positions[0] = { x: 1, y: 2 }), 'z_invalid_type', 'scenes[0].tokens[0].positions[0]'],
    ['label with spaces', (a: any) => (a.scenes[0].tokens[1].label = ' Esqueleto'), 'z_custom', 'scenes[0].tokens[1].label'],
    ['schema_version as text', (a: any) => (a.schema_version = '1'), 'z_invalid_literal', 'schema_version'],
    ['unknown root field', (a: any) => (a.extra = 1), 'z_unrecognized_keys', ''],
    ['no scenes', (a: any) => (a.scenes = []), 'z_too_small', 'scenes'],
  ])('%s', (_n, mutate, code, path) => {
    const r = run(mutate);
    expect(has(r.errors, code, path), r.errors.map((i) => formatIssue(i)).join('\n')).toBe(true);
  });

  it('book schema errors', () => {
    expect(has(run((_a, b) => (b.sections[0].blocks[0].type = 'quote')).errors, 'z_union_discriminator', 'sections[0].blocks[0].type')).toBe(true);
    expect(has(run((_a, b) => (b.sections[0].level = 4)).errors, 'z_invalid_literal')).toBe(false);
    expect(run((_a, b) => (b.sections[0].level = 4)).errors.length).toBeGreaterThan(0);
    expect(has(run((_a, b) => (b.sections[0].blocks[0].shareable = true)).errors, 'z_unrecognized_keys', 'sections[0].blocks[0]')).toBe(true);
    expect(has(run((_a, b) => { delete b.sections[3].blocks[1].md; delete b.sections[3].blocks[1].asset; }).errors, 'z_custom', 'sections[3].blocks[1]')).toBe(true);
  });

  it('reports invalid JSON and BOM', () => {
    const files = buildFiles(adv());
    files.set('adventure.json', enc('{"a":'));
    expect(has(validatePackage(files).errors, 'json_invalid')).toBe(true);
    const f2 = buildFiles(adv());
    f2.set('adventure.json', new Uint8Array([0xef, 0xbb, 0xbf, ...enc(adv())]));
    expect(has(validatePackage(f2).errors, 'bom')).toBe(true);
  });
});

describe('cross validation', () => {
  it('duplicate keys', () => {
    expect(has(run((a) => (a.scenes[1].key = 'capela')).errors, 'duplicate_key', 'scenes[1].key')).toBe(true);
    expect(has(run((a) => (a.assets[1].id = 'map-capela')).errors, 'duplicate_key', 'assets[1].id')).toBe(true);
    expect(has(run((a) => (a.scenes[0].tokens[1].key = 'irmao-tobias')).errors, 'duplicate_key', 'scenes[0].tokens[1].key')).toBe(true);
    expect(has(run((_a, b) => (b.sections[1].id = 'cap-1-introducao')).errors, 'duplicate_key', 'sections[1].id')).toBe(true);
  });

  it('missing references', () => {
    expect(has(run((a) => (a.adventure.starting_scene = 'nada')).errors, 'ref_missing', 'adventure.starting_scene')).toBe(true);
    expect(has(run((a) => (a.scenes[0].map.asset = 'nada')).errors, 'ref_missing', 'scenes[0].map.asset')).toBe(true);
    expect(has(run((a) => (a.encounters[0].scene = 'nada')).errors, 'ref_missing', 'encounters[0].scene')).toBe(true);
    expect(has(run((a) => (a.scenes[0].book_section = 'nada')).errors, 'ref_missing', 'scenes[0].book_section')).toBe(true);
    expect(has(run((_a, b) => (b.sections[2].scene = 'nada')).errors, 'ref_missing', 'sections[2].scene')).toBe(true);
    expect(has(run((a) => (a.scenes[0].tokens[0].image = 'nada')).errors, 'ref_missing', 'scenes[0].tokens[0].image')).toBe(true);
  });

  it('asset with the wrong use', () => {
    expect(has(run((a) => (a.scenes[0].map.asset = 'token-tobias')).errors, 'ref_wrong_use', 'scenes[0].map.asset')).toBe(true);
    expect(has(run((_a, b) => (b.sections[2].blocks[2].asset = 'map-capela')).errors, 'ref_wrong_use', 'sections[2].blocks[2].asset')).toBe(true);
  });

  it('encounter tokens must live in the same scene', () => {
    const r = run((a) => (a.encounters[0].tokens = ['carnical', 'irmao-tobias']));
    expect(has(r.errors, 'encounter_token_scene', 'encounters[0].tokens[1]')).toBe(true);
  });

  it('monster slug prefixes must be listed', () => {
    const r = run((a) => (a.scenes[1].tokens[0].monster_slug = 'bk_ghoul'));
    expect(has(r.errors, 'prefix_not_listed', 'scenes[1].tokens[0].monster_slug')).toBe(true);
    const ok = run((a) => {
      a.adventure.compendium_prefixes = ['', 'bk_'];
      a.scenes[1].tokens[0].monster_slug = 'bk_ghoul';
    });
    expect(ok.errors).toEqual([]);
    const rf = run((a) => (a.encounters[0].reinforcements[0].monster_slug = 'bk_zombie'));
    expect(has(rf.errors, 'prefix_not_listed', 'encounters[0].reinforcements[0].monster_slug')).toBe(true);
  });

  it('bk_ package: listed prefix works for tokens and book links', () => {
    const r = run((a, b) => {
      a.adventure.slug = 'bk_cripta';
      a.adventure.license = 'personal-copy';
      a.adventure.compendium_prefixes = ['bk_'];
      b.book.adventure = 'bk_cripta';
      b.book.slug = 'bk_cripta-livro';
      for (const t of a.scenes.flatMap((s: any) => s.tokens)) if (t.monster_slug) t.monster_slug = `bk_${t.monster_slug}`;
      a.encounters[0].reinforcements[0].monster_slug = 'bk_zombie';
      b.sections[0].blocks[0].md = 'Veja [[monster:bk_ghoul|Ghoul]] e [[monster:ghoul|Ghoul]].';
    });
    expect(r.errors.filter((i) => i.file === 'adventure.json')).toEqual([]);
    const bad = r.errors.filter((i) => i.code === 'prefix_not_listed');
    expect(bad.some((i) => i.path === 'sections[0].blocks[0].md' && i.params.slug === 'ghoul')).toBe(true);
    expect(bad.some((i) => i.params.slug === 'bk_ghoul')).toBe(false);
  });

  it('grid math follows gridDimsFor', () => {
    expect(has(run((a) => (a.scenes[0].grid.cols = 19)).errors, 'grid_cols', 'scenes[0].grid.cols')).toBe(true);
    expect(has(run((a) => (a.scenes[1].grid.rows = 13)).errors, 'grid_rows', 'scenes[1].grid.rows')).toBe(true);
    expect(has(run((a) => (a.scenes[0].grid.offset_x_px = 70)).errors, 'grid_offset', 'scenes[0].grid.offset_x_px')).toBe(true);
  });

  it('fog, pins, tokens and reinforcements stay inside the grid', () => {
    expect(has(run((a) => (a.scenes[0].fog.revealed_rects = [[0, 10, 5, 15]])).errors, 'out_of_grid', 'scenes[0].fog.revealed_rects[0]')).toBe(true);
    expect(has(run((a) => (a.scenes[0].fog.revealed_rects = [[5, 10, 0, 14]])).errors, 'fog_rect_order')).toBe(true);
    expect(has(run((a) => (a.scenes[1].fog.revealed_cells = [[15, 0]])).errors, 'out_of_grid', 'scenes[1].fog.revealed_cells[0]')).toBe(true);
    expect(has(run((a) => (a.scenes[0].pins[0].cell = [20, 2])).errors, 'out_of_grid', 'scenes[0].pins[0].cell')).toBe(true);
    expect(has(run((a) => (a.scenes[0].tokens[1].positions = [[25, 1]])).errors, 'out_of_grid', 'scenes[0].tokens[1].positions[0]')).toBe(true);
    expect(has(run((a) => (a.encounters[0].reinforcements[0].positions = [[15, 1]])).errors, 'out_of_grid')).toBe(true);
  });

  it('large token footprint must fit', () => {
    const r = run((a) => {
      a.scenes[0].tokens[1].size = 'large';
      a.scenes[0].tokens[1].positions = [[19, 3]];
    });
    expect(has(r.errors, 'token_out_of_grid', 'scenes[0].tokens[1].positions[0]')).toBe(true);
    const ok = run((a) => {
      a.scenes[0].tokens[1].size = 'large';
      a.scenes[0].tokens[1].positions = [[18, 3]];
    });
    expect(ok.errors).toEqual([]);
  });

  it('overlapping tokens warn but do not fail', () => {
    const r = run((a) => (a.scenes[0].tokens[1].positions = [[3, 11]]));
    expect(r.errors).toEqual([]);
    expect(has(r.warnings, 'tokens_overlap')).toBe(true);
  });

  it('limits on token copies and reinforcements', () => {
    const many = Array.from({ length: 50 }, (_, i) => [i % 20, i % 15]);
    const r = run((a) => {
      a.scenes[0].tokens = Array.from({ length: 7 }, (_, i) => ({
        key: `grupo-${i}`, kind: 'monster', monster_slug: 'skeleton', label: 'Esqueleto', positions: many,
      }));
    });
    expect(has(r.errors, 'limit_exceeded', 'scenes[0].tokens')).toBe(true);
    const r2 = run((a) => {
      a.encounters[0].reinforcements = [1, 2].map(() => ({ monster_slug: 'zombie', label: 'Zumbi', positions: many.slice(0, 30) }));
    });
    expect(has(r2.errors, 'limit_exceeded', 'encounters[0].reinforcements')).toBe(true);
  });

  it('levels order', () => {
    expect(has(run((a) => (a.adventure.levels = { min: 5, max: 2 })).errors, 'levels_order')).toBe(true);
  });
});

describe('book rules', () => {
  it('book.adventure must match adventure.slug', () => {
    expect(has(run((_a, b) => (b.book.adventure = 'homebrew_outra')).errors, 'book_adventure_mismatch')).toBe(true);
  });

  it('level rules', () => {
    expect(has(run((_a, b) => (b.sections[0].level = 2)).errors, 'section_first_level')).toBe(true);
    expect(has(run((_a, b) => (b.sections[1].level = 3)).errors, 'section_level_jump', 'sections[1].level')).toBe(true);
  });

  it('links: unresolved, unknown kind, bad prefix', () => {
    const r = run((_a, b) => {
      b.sections[0].blocks[0].md = '[[scene:nada|X]] [[section:nada|Y]] [[encounter:nada|Z]] [[rule:grapple|R]] [[monster:bk_x|M]] [[monster:Ghoul|G]]';
    });
    const codes = r.errors.map((i) => i.code);
    expect(codes.filter((c) => c === 'ref_missing')).toHaveLength(3);
    expect(codes).toContain('link_kind_unknown');
    expect(codes).toContain('prefix_not_listed');
    expect(codes).toContain('link_bad_target');
  });

  it('links in adventure notes are checked too', () => {
    const r = run((a) => (a.scenes[0].notes.outcomes_md = 'Va para [[scene:nada|A Cripta]].'));
    expect(has(r.errors, 'ref_missing', 'scenes[0].notes.outcomes_md')).toBe(true);
  });

  it('without book.json, Book references are warnings', () => {
    const a = adv();
    const files = buildFiles(a);
    const r = validatePackage(files);
    expect(r.errors).toEqual([]);
    expect(has(r.warnings, 'ref_without_book')).toBe(true);
  });

  it('external URLs are errors; HTML and images are warnings', () => {
    const r = run((_a, b) => {
      b.sections[0].blocks[0].md = 'Veja https://example.com e <b>x</b> e ![i](a.png) e\n> citacao';
    });
    expect(has(r.errors, 'external_url', 'sections[0].blocks[0].md')).toBe(true);
    expect(r.warnings.filter((i) => i.code === 'unsafe_markup').length).toBeGreaterThanOrEqual(3);
    // attribution may carry a URL
    expect(run((a) => (a.adventure.attribution = 'CC-BY-4.0, see https://example.com')).errors).toEqual([]);
  });

  it('notes stay in their own fields: gm_note and notes are strict', () => {
    const r = run((a) => (a.scenes[0].tokens[0].notes = 'segredo'));
    expect(has(r.errors, 'z_unrecognized_keys', 'scenes[0].tokens[0]')).toBe(true);
  });
});

describe('files and images', () => {
  it('declared asset without file, and file without asset', () => {
    const a = adv();
    const files = buildFiles(a);
    files.delete('images/maps/capela.webp');
    files.set('images/extra/sobra.png', fakePng(10, 10));
    const r = validatePackage(files);
    expect(has(r.errors, 'asset_file_missing', 'assets[0].path')).toBe(true);
    expect(r.errors.some((i) => i.code === 'image_undeclared' && i.file === 'images/extra/sobra.png')).toBe(true);
  });

  it('size and type are read from the file header', () => {
    const a = adv();
    const files = buildFiles(a);
    files.set('images/maps/capela.webp', fakeWebp(1000, 1000));
    files.set('images/tokens/irmao-tobias.png', fakeJpeg(280, 280));
    files.set('images/book/sino-rachado.jpg', new Uint8Array([1, 2, 3, 4]));
    const r = validatePackage(files);
    expect(has(r.errors, 'image_size_mismatch', 'assets[0].width')).toBe(true);
    expect(has(r.errors, 'image_type_mismatch', 'assets[2].media_type')).toBe(true);
    expect(has(r.errors, 'image_unreadable', 'assets[3].path')).toBe(true);
  });

  it('junk files and bad names are errors in zip mode, ignored in folder mode', () => {
    const files = buildFiles(adv(), bk(), {
      '.DS_Store': enc('x'),
      '__MACOSX/._a': enc('x'),
      'images/Maps/Capela.PNG': fakePng(5, 5),
    });
    const strict = validatePackage(files);
    expect(strict.errors.filter((i) => i.code === 'unexpected_file')).toHaveLength(2);
    expect(has(strict.errors, 'bad_file_name')).toBe(true);
    const folder = validatePackage(files, { strictFiles: false });
    expect(folder.errors.filter((i) => i.code === 'unexpected_file')).toHaveLength(0);
  });

  it('missing adventure.json', () => {
    const r = validatePackage(new Map());
    expect(has(r.errors, 'file_missing')).toBe(true);
  });

  it('zip reader refuses oversized and unsafe entries without inflating them', () => {
    const big = new Uint8Array(2 * 1024 * 1024 + 1);
    const { files, issues } = readDndmod(zipOf(new Map([['adventure.json', big], ['../evil.png', fakePng(1, 1)]])));
    expect(files.size).toBe(0);
    expect(issues.map((i) => i.code).sort()).toEqual(['file_too_large', 'zip_entry_unsafe']);
    expect(() => readDndmod(new Uint8Array([1, 2, 3]))).toThrow();
  });
});

describe('helpers', () => {
  it('image header readers', () => {
    expect(readImageInfo(fakePng(70, 80))).toEqual({ mediaType: 'image/png', width: 70, height: 80 });
    expect(readImageInfo(fakeJpeg(900, 600))).toEqual({ mediaType: 'image/jpeg', width: 900, height: 600 });
    expect(readImageInfo(fakeWebp(1400, 1000))).toEqual({ mediaType: 'image/webp', width: 1400, height: 1000 });
    expect(readImageInfo(new Uint8Array(40))).toBeNull();
  });

  it('slugPrefix', () => {
    expect(slugPrefix('goblin-warrior')).toBe('');
    expect(slugPrefix('bk_goblin')).toBe('bk_');
    expect(slugPrefix('srd_crowbar')).toBe('');
  });

  it('messages exist in English and Portuguese for every issue the tests produce', () => {
    const r = run((a, b) => {
      a.scenes[0].tokens[1].hp = 1;
      a.scenes[0].grid.cols = 3;
      b.sections[0].level = 3;
    });
    for (const i of r.issues) {
      expect(describeIssue(i, 'en')).not.toMatch(/^[a-z_]+ \{/);
      expect(describeIssue(i, 'pt')).not.toMatch(/^[a-z_]+ \{/);
    }
  });
});
