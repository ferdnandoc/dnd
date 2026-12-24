import type { z } from 'zod';
import { gridDimsFor } from '../gridDims';
import { readImageInfo } from './imageInfo';
import { expandFog } from './install';
import {
  type Issue,
  formatFormat,
  isForbiddenStatField,
  issue,
  pathToString,
} from './messages';
import {
  type Adventure,
  type Book,
  ASSET_PATH_RE,
  COMPENDIUM_SLUG_RE,
  KEY_RE,
  adventureSchema,
  bookSchema,
} from './schemas';
import { MAX_WALL_SEGMENTS, doorProblems, reachableCells, wallSegments } from './sceneGeometry';
import { isSoundTheme } from '../soundThemes';
import { type PackageFiles, maxBytesFor } from './zip';

export const ADVENTURE_FILE = 'adventure.json';
export const BOOK_FILE = 'book.json';

/** Compendium kinds accepted in [[kind:slug|Name]] links (app/src/lib/compendium/kinds.ts). */
export const COMPENDIUM_LINK_KINDS = [
  'monster', 'spell', 'item', 'class', 'subclass', 'background', 'species', 'feat',
  'character-option', 'class-option', 'language', 'condition', 'disease', 'action',
  'object', 'trap', 'hazard', 'deity', 'cult', 'boon', 'gift', 'deck', 'table',
  'item-property', 'vehicle', 'bastion-facility', 'psionic',
] as const;
const PACKAGE_LINK_KINDS = ['scene', 'encounter', 'section'] as const;

const FOOTPRINT: Record<string, number> = {
  tiny: 1, small: 1, medium: 1, large: 2, huge: 3, gargantuan: 4,
};

export const MAX_TOKENS_PER_SCENE = 300;
export const MAX_TOKENS_PER_ADVENTURE = 2000;
export const MAX_REINFORCEMENT_POSITIONS = 50;

export interface ValidateOptions {
  /** Zip mode: any file besides adventure.json, book.json and images/ is an error. Default true. */
  strictFiles?: boolean;
  /** Compare images in the package with "assets". Default true. */
  checkImages?: boolean;
}

export interface ValidationResult {
  issues: Issue[];
  errors: Issue[];
  warnings: Issue[];
  adventure?: Adventure;
  book?: Book;
}

type Parts = ReadonlyArray<string | number>;

/** "bk_goblin" -> "bk_"; "goblin" -> ""; the SRD item prefix "srd_" counts as "". */
export function slugPrefix(slug: string): string {
  const m = /^([a-z0-9]{1,15})_/.exec(slug);
  if (!m || m[1] === 'srd') return '';
  return `${m[1]}_`;
}

export function tokenFootprint(size: string | undefined): number {
  return (size && FOOTPRINT[size]) || 1;
}

/** Type name of a rejected value, as shown in z_invalid_type / z_invalid_enum messages. */
function receivedType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number' && Number.isFinite(value) && !Number.isInteger(value)) return 'float';
  return typeof value;
}

/** The issues must come from safeParse(..., { reportInput: true }). */
function zodToIssues(file: string, zi: z.core.$ZodIssue[]): Issue[] {
  const out: Issue[] = [];
  const push = (code: string, path: ReadonlyArray<PropertyKey>, params: Record<string, unknown>) =>
    out.push(issue('error', code, file, pathToString(path as Parts), params));
  for (const z of zi) {
    if (formatFormat(z.message, 'en') !== undefined) {
      push('z_custom', z.path, { message: z.message });
      continue;
    }
    switch (z.code) {
      case 'invalid_type':
        push('z_invalid_type', z.path, {
          expected: z.expected === 'int' ? 'integer' : z.expected,
          received: receivedType(z.input),
        });
        break;
      case 'invalid_value':
        if (z.values.length === 1) push('z_invalid_literal', z.path, { expected: z.values[0] });
        else if (!z.values.some((v) => typeof v === typeof z.input))
          push('z_invalid_type', z.path, { expected: typeof z.values[0], received: receivedType(z.input) });
        else push('z_invalid_enum', z.path, { options: z.values, received: z.input });
        break;
      case 'invalid_union':
        if (z.discriminator) push('z_union_discriminator', z.path, { options: 'options' in z ? z.options : [] });
        else push('z_other', z.path, { message: z.message });
        break;
      case 'unrecognized_keys': {
        const bad = z.keys.filter(isForbiddenStatField);
        if (bad.length) push('forbidden_stat_field', z.path, { keys: bad });
        const rest = z.keys.filter((k) => !isForbiddenStatField(k));
        if (rest.length) push('z_unrecognized_keys', z.path, { keys: rest });
        break;
      }
      case 'too_small':
        push('z_too_small', z.path, { type: z.origin, min: z.minimum });
        break;
      case 'too_big':
        push('z_too_big', z.path, { type: z.origin, max: z.maximum });
        break;
      default:
        push('z_other', z.path, { message: z.message });
    }
  }
  return out;
}

function decodeJson(
  file: string,
  bytes: Uint8Array,
  issues: Issue[],
): unknown | undefined {
  const limit = maxBytesFor(file);
  if (bytes.length > limit) {
    issues.push(issue('error', 'file_too_large', file, '', { name: file, size: bytes.length, limit }));
    return undefined;
  }
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    issues.push(issue('error', 'bom', file, ''));
    bytes = bytes.subarray(3);
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch (e) {
    issues.push(issue('error', 'json_invalid', file, '', { error: e instanceof Error ? e.message : String(e) }));
    return undefined;
  }
}

const TEXT_KEYS = new Set(['md', 'intro_md', 'purpose_md', 'outcomes_md', 'note_md', 'notes_md', 'caption', 'gm_note', 'summary']);
const URL_EXEMPT_KEYS = new Set(['$schema', 'attribution']);
const LINK_RE = /\[\[([^:\]|]+):([^|\]]*)(?:\|([^\]]*))?\]\]/g;

function walkStrings(
  node: unknown,
  parts: (string | number)[],
  cb: (value: string, parts: Parts, key: string) => void,
): void {
  if (typeof node === 'string') {
    const last = parts[parts.length - 1];
    cb(node, parts, typeof last === 'string' ? last : '');
  } else if (Array.isArray(node)) {
    node.forEach((v, i) => walkStrings(v, [...parts, i], cb));
  } else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) walkStrings(v, [...parts, k], cb);
  }
}

interface Targets {
  scenes: Set<string>;
  encounters: Set<string>;
  sections: Set<string> | null;
  prefixes: string[];
}

function scanTexts(file: string, doc: unknown, t: Targets | null, issues: Issue[]): void {
  walkStrings(doc, [], (value, parts, key) => {
    const path = pathToString(parts);
    if (!URL_EXEMPT_KEYS.has(key)) {
      const m = /\b(?:https?:\/\/|www\.)[^\s)\]>"']+/i.exec(value);
      if (m) issues.push(issue('error', 'external_url', file, path, { url: m[0] }));
    }
    if (!TEXT_KEYS.has(key)) return;
    const warn = (what: string) => issues.push(issue('warning', 'unsafe_markup', file, path, { what }));
    if (/!\[[^\]]*\]\([^)]*\)/.test(value)) warn('inline image ![...](...) (use an image block)');
    else if (/\[[^\]]*\]\([^)]*\)/.test(value)) warn('link [text](url)');
    if (/<\/?[a-zA-Z][^>]*>/.test(value)) warn('HTML');
    if (/^\s*>/m.test(value)) warn('quote ">" (use a read_aloud block)');
    if (!t) return;
    for (const m of value.matchAll(LINK_RE)) {
      const kind = m[1];
      const target = m[2];
      if ((PACKAGE_LINK_KINDS as readonly string[]).includes(kind)) {
        if (!KEY_RE.test(target)) {
          issues.push(issue('error', 'link_bad_target', file, path, { target, expected: 'key' }));
          continue;
        }
        const set = kind === 'scene' ? t.scenes : kind === 'encounter' ? t.encounters : t.sections;
        if (set === null) {
          issues.push(issue('warning', 'ref_without_book', file, path, { kind: 'section link', key: target }));
        } else if (!set.has(target)) {
          issues.push(issue('error', 'ref_missing', file, path, { kind, key: target }));
        }
      } else if ((COMPENDIUM_LINK_KINDS as readonly string[]).includes(kind)) {
        if (!COMPENDIUM_SLUG_RE.test(target)) {
          issues.push(issue('error', 'link_bad_target', file, path, { target, expected: 'compendium slug' }));
          continue;
        }
        const prefix = slugPrefix(target);
        if (!t.prefixes.includes(prefix)) {
          issues.push(
            issue('error', 'prefix_not_listed', file, path, { slug: target, prefix, allowed: t.prefixes }),
          );
        }
      } else {
        issues.push(issue('error', 'link_kind_unknown', file, path, { kind }));
      }
    }
  });
}

class KeyIndex {
  private seen = new Map<string, string>();
  constructor(
    private file: string,
    private kind: string,
    private issues: Issue[],
  ) {}
  add(key: string, parts: Parts): void {
    const first = this.seen.get(key);
    if (first !== undefined) {
      this.issues.push(
        issue('error', 'duplicate_key', this.file, pathToString(parts), { kind: this.kind, key, first }),
      );
    } else this.seen.set(key, pathToString(parts));
  }
  has(key: string): boolean {
    return this.seen.has(key);
  }
  keys(): Set<string> {
    return new Set(this.seen.keys());
  }
}

function checkAdventure(
  adv: Adventure,
  files: PackageFiles,
  opts: Required<ValidateOptions>,
  bookSections: Set<string> | null,
  issues: Issue[],
): void {
  const F = ADVENTURE_FILE;
  const err = (code: string, parts: Parts, params: Record<string, unknown> = {}) =>
    issues.push(issue('error', code, F, pathToString(parts), params));
  const warn = (code: string, parts: Parts, params: Record<string, unknown> = {}) =>
    issues.push(issue('warning', code, F, pathToString(parts), params));

  const info = adv.adventure;
  if (info.levels.min > info.levels.max) err('levels_order', ['adventure', 'levels', 'min']);

  const soundRef = (theme: string | undefined, parts: Parts) => {
    if (theme !== undefined && !isSoundTheme(theme)) warn('sound_theme_unknown', [...parts, 'sound_theme'], { theme });
  };
  soundRef(info.sound_theme, ['adventure']);

  // assets
  const assetIds = new KeyIndex(F, 'asset', issues);
  const assetPaths = new Map<string, string>();
  const assetById = new Map<string, Adventure['assets'][number]>();
  adv.assets.forEach((a, i) => {
    assetIds.add(a.id, ['assets', i, 'id']);
    assetById.set(a.id, a);
    const other = assetPaths.get(a.path);
    if (other !== undefined) err('duplicate_key', ['assets', i, 'path'], { kind: 'asset path', key: a.path, first: other });
    else assetPaths.set(a.path, pathToString(['assets', i, 'path']));
  });
  const needAsset = (id: string, uses: string[], parts: Parts, file = F) => {
    const a = assetById.get(id);
    if (!a) issues.push(issue('error', 'ref_missing', file, pathToString(parts), { kind: 'asset', key: id }));
    else if (!uses.includes(a.use)) {
      issues.push(
        issue('error', 'ref_wrong_use', file, pathToString(parts), { key: id, use: a.use, expected: uses }),
      );
    }
  };

  if (opts.checkImages) {
    adv.assets.forEach((a, i) => {
      const bytes = files.get(a.path);
      if (!bytes) return err('asset_file_missing', ['assets', i, 'path'], { path: a.path });
      const ext = a.path.split('.').pop();
      const extType = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
      if (extType !== a.media_type) {
        err('ext_media_mismatch', ['assets', i, 'path'], { path: a.path, declared: a.media_type });
      }
      const real = readImageInfo(bytes);
      if (!real) return err('image_unreadable', ['assets', i, 'path'], { path: a.path });
      if (real.mediaType !== a.media_type) {
        err('image_type_mismatch', ['assets', i, 'media_type'], { declared: a.media_type, actual: real.mediaType });
      }
      if (real.width !== a.width || real.height !== a.height) {
        err('image_size_mismatch', ['assets', i, 'width'], {
          declared: `${a.width}x${a.height}`,
          actual: `${real.width}x${real.height}`,
        });
      }
    });
    for (const name of files.keys()) {
      if (name.startsWith('images/') && ASSET_PATH_RE.test(name) && !assetPaths.has(name)) {
        issues.push(issue('error', 'image_undeclared', name, '', { path: name }));
      }
    }
  }

  const sectionRef = (id: string, parts: Parts) => {
    if (bookSections === null) warn('ref_without_book', parts, { kind: 'section', key: id });
    else if (!bookSections.has(id)) err('ref_missing', parts, { kind: 'Book section', key: id });
  };

  const allowed = info.compendium_prefixes;
  const slugRef = (slug: string, parts: Parts) => {
    const prefix = slugPrefix(slug);
    if (!allowed.includes(prefix)) err('prefix_not_listed', parts, { slug, prefix, allowed });
  };

  // scenes
  const sceneIdx = new KeyIndex(F, 'scene', issues);
  const sceneTokenKeys = new Map<string, Set<string>>();
  const sceneGrid = new Map<string, { cols: number; rows: number }>();
  let totalTokens = 0;
  adv.scenes.forEach((sc, si) => {
    const sp: Parts = ['scenes', si];
    sceneIdx.add(sc.key, [...sp, 'key']);
    sceneGrid.set(sc.key, { cols: sc.grid.cols, rows: sc.grid.rows });
    soundRef(sc.sound_theme, sp);
    needAsset(sc.map.asset, ['map'], [...sp, 'map', 'asset']);
    if (sc.book_section) sectionRef(sc.book_section, [...sp, 'book_section']);

    const g = sc.grid;
    for (const f of ['offset_x_px', 'offset_y_px'] as const) {
      if (g[f] >= g.cell_size_px) err('grid_offset', [...sp, 'grid', f], { value: g[f], cell: g.cell_size_px });
    }
    const mapAsset = assetById.get(sc.map.asset);
    if (mapAsset) {
      const dims = gridDimsFor(mapAsset.width, mapAsset.height, g.cell_size_px, g.offset_x_px, g.offset_y_px);
      if (dims.cols !== g.cols) {
        err('grid_cols', [...sp, 'grid', 'cols'], {
          expected: dims.cols, found: g.cols, width: mapAsset.width, offset: g.offset_x_px, cell: g.cell_size_px,
        });
      }
      if (dims.rows !== g.rows) {
        err('grid_rows', [...sp, 'grid', 'rows'], {
          expected: dims.rows, found: g.rows, height: mapAsset.height, offset: g.offset_y_px, cell: g.cell_size_px,
        });
      }
    }
    const inGrid = (c: number, r: number) => c < g.cols && r < g.rows;
    const outCell = (parts: Parts, c: number, r: number) =>
      err('out_of_grid', parts, { col: c, row: r, cols: g.cols, rows: g.rows });

    sc.fog.revealed_rects?.forEach(([c0, r0, c1, r1], i) => {
      const p: Parts = [...sp, 'fog', 'revealed_rects', i];
      if (c0 > c1 || r0 > r1) err('fog_rect_order', p);
      if (!inGrid(c1, r1)) outCell(p, c1, r1);
    });
    sc.fog.revealed_cells?.forEach(([c, r], i) => {
      if (!inGrid(c, r)) outCell([...sp, 'fog', 'revealed_cells', i], c, r);
    });

    const pinKeys = new KeyIndex(F, 'pin', issues);
    sc.pins?.forEach((pin, i) => {
      const p: Parts = [...sp, 'pins', i];
      pinKeys.add(pin.key, [...p, 'key']);
      if (!inGrid(pin.cell[0], pin.cell[1])) outCell([...p, 'cell'], pin.cell[0], pin.cell[1]);
      if (pin.book_section) sectionRef(pin.book_section, [...p, 'book_section']);
    });

    const tokenKeys = new KeyIndex(F, 'token', issues);
    const occupied = new Map<string, string>();
    let sceneTotal = 0;
    sc.tokens.forEach((tk, ti) => {
      const tp: Parts = [...sp, 'tokens', ti];
      tokenKeys.add(tk.key, [...tp, 'key']);
      if (tk.monster_slug) slugRef(tk.monster_slug, [...tp, 'monster_slug']);
      if (tk.image) needAsset(tk.image, ['token'], [...tp, 'image']);
      const fp = tokenFootprint(tk.size);
      sceneTotal += tk.positions.length;
      tk.positions.forEach(([c, r], pi) => {
        const pp: Parts = [...tp, 'positions', pi];
        if (c + fp > g.cols || r + fp > g.rows) {
          if (fp === 1) outCell(pp, c, r);
          else err('token_out_of_grid', pp, { size: tk.size, footprint: fp, col: c, row: r, cols: g.cols, rows: g.rows });
          return;
        }
        for (let dc = 0; dc < fp; dc++) {
          for (let dr = 0; dr < fp; dr++) {
            const id = `${c + dc},${r + dr}`;
            const other = occupied.get(id);
            const me = `${tk.key}#${pi + 1}`;
            if (other !== undefined && !other.startsWith(`${tk.key}#`)) {
              warn('tokens_overlap', pp, { col: c + dc, row: r + dr, other });
            } else if (other === undefined) occupied.set(id, me);
          }
        }
      });
    });
    totalTokens += sceneTotal;
    if (sceneTotal > MAX_TOKENS_PER_SCENE) {
      err('limit_exceeded', [...sp, 'tokens'], { what: 'token copies in one scene', count: sceneTotal, max: MAX_TOKENS_PER_SCENE });
    }
    sceneTokenKeys.set(sc.key, tokenKeys.keys());

    // walls and lights
    let pointsFit = true;
    sc.walls?.forEach((w, wi) =>
      w.points.forEach(([x, y], pi) => {
        if (x <= g.cols && y <= g.rows) return;
        pointsFit = false;
        err('point_out_of_grid', [...sp, 'walls', wi, 'points', pi], { x, y, cols: g.cols, rows: g.rows });
      }),
    );
    sc.lights?.forEach((l, li) => {
      if (!inGrid(l.cell[0], l.cell[1])) outCell([...sp, 'lights', li, 'cell'], l.cell[0], l.cell[1]);
    });
    const segments = wallSegments(sc.walls);
    if (segments.length > MAX_WALL_SEGMENTS) {
      err('limit_exceeded', [...sp, 'walls'], { what: 'wall segments in one scene', count: segments.length, max: MAX_WALL_SEGMENTS });
    } else if (segments.length > 0 && pointsFit) {
      for (const d of doorProblems(segments, g.cols, g.rows)) {
        const p: Parts = [...sp, 'walls', d.wall];
        if (d.over !== undefined) warn('door_over_wall', p, { kind: d.kind, wall: pathToString([...sp, 'walls', d.over]) });
        else warn('door_detached', p, { kind: d.kind, x: d.loose[0], y: d.loose[1] });
      }
      const start = expandFog(sc.fog).filter(([c, r]) => inGrid(c, r));
      if (sc.fog.enabled && start.length > 0) {
        const reach = reachableCells(segments, g.cols, g.rows, start);
        const sealed = (parts: Parts, [c, r]: readonly [number, number]) => {
          if (inGrid(c, r) && !reach[r * g.cols + c]) warn('unreachable', parts, { col: c, row: r });
        };
        sc.tokens.forEach((t, ti) => t.positions.forEach((pos, pi) => sealed([...sp, 'tokens', ti, 'positions', pi], pos)));
        sc.pins?.forEach((pin, i) => sealed([...sp, 'pins', i, 'cell'], pin.cell));
      }
      if (sc.lighting?.ambient === 'dark' && !sc.lights?.some((l) => l.kind !== 'darkness') && !sc.tokens.some((t) => t.light)) {
        warn('dark_without_light', [...sp, 'lighting', 'ambient']);
      }
    }
  });
  if (totalTokens > MAX_TOKENS_PER_ADVENTURE) {
    err('limit_exceeded', ['scenes'], { what: 'token copies in the adventure', count: totalTokens, max: MAX_TOKENS_PER_ADVENTURE });
  }
  if (!sceneIdx.has(info.starting_scene)) {
    err('ref_missing', ['adventure', 'starting_scene'], { kind: 'scene', key: info.starting_scene });
  }

  // encounters
  const encIdx = new KeyIndex(F, 'encounter', issues);
  adv.encounters?.forEach((en, ei) => {
    const ep: Parts = ['encounters', ei];
    encIdx.add(en.key, [...ep, 'key']);
    if (en.book_section) sectionRef(en.book_section, [...ep, 'book_section']);
    soundRef(en.sound_theme, ep);
    const keys = sceneTokenKeys.get(en.scene);
    const grid = sceneGrid.get(en.scene);
    if (!keys || !grid) err('ref_missing', [...ep, 'scene'], { kind: 'scene', key: en.scene });
    else {
      en.tokens.forEach((k, i) => {
        if (!keys.has(k)) err('encounter_token_scene', [...ep, 'tokens', i], { key: k, scene: en.scene });
      });
    }
    let total = 0;
    en.reinforcements?.forEach((rf, ri) => {
      const rp: Parts = [...ep, 'reinforcements', ri];
      slugRef(rf.monster_slug, [...rp, 'monster_slug']);
      total += rf.positions.length;
      rf.positions.forEach(([c, r], pi) => {
        if (grid && (c >= grid.cols || r >= grid.rows)) {
          err('out_of_grid', [...rp, 'positions', pi], { col: c, row: r, cols: grid.cols, rows: grid.rows });
        }
      });
    });
    if (total > MAX_REINFORCEMENT_POSITIONS) {
      err('limit_exceeded', [...ep, 'reinforcements'], { what: 'reinforcement positions in one encounter', count: total, max: MAX_REINFORCEMENT_POSITIONS });
    }
  });
}

function checkBook(book: Book, adv: Adventure | undefined, issues: Issue[]): void {
  const F = BOOK_FILE;
  const err = (code: string, parts: Parts, params: Record<string, unknown> = {}) =>
    issues.push(issue('error', code, F, pathToString(parts), params));
  if (adv && book.book.adventure !== adv.adventure.slug) {
    err('book_adventure_mismatch', ['book', 'adventure'], { found: book.book.adventure, expected: adv.adventure.slug });
  }
  const sections = new KeyIndex(F, 'section', issues);
  const handouts = new KeyIndex(F, 'handout', issues);
  const assetUse = new Map(adv?.assets.map((a) => [a.id, a.use]));
  const sceneKeys = new Set(adv?.scenes.map((s) => s.key));
  let prev = 0;
  book.sections.forEach((sec, si) => {
    const sp: Parts = ['sections', si];
    sections.add(sec.id, [...sp, 'id']);
    if (si === 0 && sec.level !== 1) err('section_first_level', [...sp, 'level']);
    else if (si > 0 && sec.level > prev + 1) err('section_level_jump', [...sp, 'level'], { prev, level: sec.level });
    prev = sec.level;
    if (adv && sec.scene && !sceneKeys.has(sec.scene)) {
      err('ref_missing', [...sp, 'scene'], { kind: 'scene', key: sec.scene });
    }
    sec.blocks.forEach((b, bi) => {
      const bp: Parts = [...sp, 'blocks', bi];
      if (b.type === 'handout') handouts.add(b.key, [...bp, 'key']);
      if ((b.type === 'image' || b.type === 'handout') && b.asset && adv) {
        const use = assetUse.get(b.asset);
        if (use === undefined) err('ref_missing', [...bp, 'asset'], { kind: 'asset', key: b.asset });
        else if (use !== 'book-image' && use !== 'handout') {
          err('ref_wrong_use', [...bp, 'asset'], { key: b.asset, use, expected: ['book-image', 'handout'] });
        }
      }
    });
  });
}

export function validatePackage(files: PackageFiles, options: ValidateOptions = {}): ValidationResult {
  const opts: Required<ValidateOptions> = {
    strictFiles: options.strictFiles ?? true,
    checkImages: options.checkImages ?? true,
  };
  const issues: Issue[] = [];

  for (const [name, bytes] of files) {
    if (name === ADVENTURE_FILE || name === BOOK_FILE) continue;
    if (name.startsWith('images/')) {
      if (!ASSET_PATH_RE.test(name)) issues.push(issue('error', 'bad_file_name', name, '', { name }));
      else if (bytes.length > maxBytesFor(name)) {
        issues.push(issue('error', 'file_too_large', name, '', { name, size: bytes.length, limit: maxBytesFor(name) }));
      }
    } else if (opts.strictFiles) {
      issues.push(issue('error', 'unexpected_file', name, '', { name }));
    }
  }

  const advBytes = files.get(ADVENTURE_FILE);
  if (!advBytes) {
    issues.push(issue('error', 'file_missing', ADVENTURE_FILE, '', { name: ADVENTURE_FILE }));
    return finish(issues);
  }

  const advJson = decodeJson(ADVENTURE_FILE, advBytes, issues);
  let adventure: Adventure | undefined;
  if (advJson !== undefined) {
    const r = adventureSchema.safeParse(advJson, { reportInput: true });
    if (r.success) adventure = r.data;
    else issues.push(...zodToIssues(ADVENTURE_FILE, r.error.issues));
  }

  const bookBytes = files.get(BOOK_FILE);
  let bookJson: unknown;
  let book: Book | undefined;
  if (bookBytes) {
    bookJson = decodeJson(BOOK_FILE, bookBytes, issues);
    if (bookJson !== undefined) {
      const r = bookSchema.safeParse(bookJson, { reportInput: true });
      if (r.success) book = r.data;
      else issues.push(...zodToIssues(BOOK_FILE, r.error.issues));
    }
  }

  const hasBook = bookBytes !== undefined;
  const bookSections = book ? new Set(book.sections.map((s) => s.id)) : hasBook ? undefined : null;

  if (adventure) {
    const noImages = opts.checkImages && !Array.from(files.keys()).some((n) => n.startsWith('images/'));
    if (noImages && !opts.strictFiles) {
      // folder of JSON files only (like docs/adventure-templates): skip the image file checks
      issues.push(issue('warning', 'images_not_checked', ADVENTURE_FILE, ''));
    }
    checkAdventure(
      adventure,
      files,
      { ...opts, checkImages: opts.checkImages && !(noImages && !opts.strictFiles) },
      bookSections === undefined ? null : bookSections,
      issues,
    );
  }
  if (book) checkBook(book, adventure, issues);

  if (adventure) {
    const targets: Targets = {
      scenes: new Set(adventure.scenes.map((s) => s.key)),
      encounters: new Set((adventure.encounters ?? []).map((e) => e.key)),
      sections: book ? new Set(book.sections.map((s) => s.id)) : null,
      prefixes: adventure.adventure.compendium_prefixes,
    };
    scanTexts(ADVENTURE_FILE, advJson, targets, issues);
    if (book) scanTexts(BOOK_FILE, bookJson, targets, issues);
  } else {
    scanTexts(ADVENTURE_FILE, advJson, null, issues);
    if (bookJson !== undefined) scanTexts(BOOK_FILE, bookJson, null, issues);
  }

  return { ...finish(issues), adventure, book };
}

function finish(issues: Issue[]): ValidationResult {
  return {
    issues,
    errors: issues.filter((i) => i.severity === 'error'),
    warnings: issues.filter((i) => i.severity === 'warning'),
  };
}
