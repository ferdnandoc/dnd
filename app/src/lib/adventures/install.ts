import { gridDimsFor } from '../gridDims';
import type { Adventure, Book } from './schemas';
import { wallSegments } from './sceneGeometry';

/**
 * Pure logic of the adventure installer (phase A2): what the preview shows, what is sent to
 * install_adventure and how a re-install is predicted. No network, no DOM. The database function
 * (supabase/migrations/20261221120000_adventures_install.sql) repeats the checks that matter.
 */

export const ADVENTURE_BUCKET = 'adventure-assets';

export type AssetUse = Adventure['assets'][number]['use'];
export type MediaType = Adventure['assets'][number]['media_type'];

/** `table` objects can be read by players when shown; `gm` objects are for the game master. */
export function assetArea(use: AssetUse): 'table' | 'gm' {
  return use === 'map' || use === 'token' ? 'table' : 'gm';
}

export function extensionFor(mediaType: MediaType): 'png' | 'jpg' | 'webp' {
  return mediaType === 'image/png' ? 'png' : mediaType === 'image/webp' ? 'webp' : 'jpg';
}

/** {campaign_id}/{adventure_slug}/{area}/{sha256}.{ext}: the hash makes re-uploads idempotent. */
export function assetStoragePath(
  campaignId: string,
  adventureSlug: string,
  use: AssetUse,
  sha256: string,
  mediaType: MediaType,
): string {
  return `${campaignId}/${adventureSlug}/${assetArea(use)}/${sha256}.${extensionFor(mediaType)}`;
}

export interface UploadedAsset {
  id: string;
  storage_path: string;
  area: 'table' | 'gm';
  media_type: MediaType;
  width: number;
  height: number;
}

export function buildUploads(
  adventure: Adventure,
  campaignId: string,
  hashes: ReadonlyMap<string, string>,
): UploadedAsset[] {
  return adventure.assets.map((a) => {
    const hash = hashes.get(a.id);
    if (!hash) throw new Error(`missing hash for asset ${a.id}`);
    return {
      id: a.id,
      storage_path: assetStoragePath(campaignId, adventure.adventure.slug, a.use, hash, a.media_type),
      area: assetArea(a.use),
      media_type: a.media_type,
      width: a.width,
      height: a.height,
    };
  });
}

/** Arguments of the install_adventure RPC. */
export function buildRpcArgs(
  campaignId: string,
  adventure: Adventure,
  book: Book | undefined,
  uploads: UploadedAsset[],
) {
  return {
    p_campaign_id: campaignId,
    p_adventure: adventure,
    p_book: book ?? null,
    p_assets: uploads,
  };
}

/** Revealed rectangles (inclusive) and single cells expanded, repeats dropped, sorted by (col, row). */
export function expandFog(fog: {
  revealed_rects?: ReadonlyArray<readonly [number, number, number, number]>;
  revealed_cells?: ReadonlyArray<readonly [number, number]>;
}): [number, number][] {
  const seen = new Set<number>();
  const out: [number, number][] = [];
  const add = (c: number, r: number) => {
    const k = c * 1000 + r;
    if (!seen.has(k)) {
      seen.add(k);
      out.push([c, r]);
    }
  };
  for (const [c0, r0, c1, r1] of fog.revealed_rects ?? []) {
    for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) add(c, r);
  }
  for (const [c, r] of fog.revealed_cells ?? []) add(c, r);
  return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

/** "Rat 1", "Rat 2" for several positions; the plain label for one. */
export function numberedLabels(label: string, count: number): string[] {
  if (count <= 1) return [label];
  return Array.from({ length: count }, (_, i) => `${label} ${i + 1}`);
}

/** Object key the database uses for one copy of a token: "scene/token#n" (n counts from 1). */
export const tokenObjectKey = (scene: string, token: string, n: number) => `${scene}/${token}#${n}`;

export type MonsterStatus = 'found' | 'missing' | 'pack_not_linked';

export interface MonsterFact {
  slug: string;
  pack_id: string;
}
export interface PackFact {
  id: string;
  visibility: string;
}

/**
 * found: the pack is readable and linked to the campaign (or public); missing: the slug is not in any
 * pack the game master reads (the token is installed with the slug and gets a sheet when the pack
 * arrives); pack_not_linked: the monster exists but its pack is not linked to this campaign (the token
 * is installed without the slug).
 */
export function classifyMonster(
  slug: string,
  monsters: ReadonlyMap<string, MonsterFact>,
  packs: ReadonlyMap<string, PackFact>,
  linkedPackIds: ReadonlySet<string>,
): MonsterStatus {
  const m = monsters.get(slug);
  if (!m) return 'missing';
  const pack = packs.get(m.pack_id);
  if (pack?.visibility === 'public' || linkedPackIds.has(m.pack_id)) return 'found';
  return 'pack_not_linked';
}

export interface MonsterPreviewRow {
  slug: string;
  tokens: number;
  status: MonsterStatus;
}

/** Distinct monster slugs of the adventure (tokens and reinforcements) with how many copies use each. */
export function monsterSlugs(adventure: Adventure): Map<string, number> {
  const out = new Map<string, number>();
  for (const sc of adventure.scenes) {
    for (const t of sc.tokens) {
      if (t.monster_slug) out.set(t.monster_slug, (out.get(t.monster_slug) ?? 0) + t.positions.length);
    }
  }
  for (const en of adventure.encounters ?? []) {
    for (const r of en.reinforcements ?? []) {
      out.set(r.monster_slug, (out.get(r.monster_slug) ?? 0) + r.positions.length);
    }
  }
  return out;
}

const LINK_RE = /\[\[([^:\]|]+):([^|\]]*)(?:\|([^\]]*))?\]\]/g;
const PACKAGE_KINDS = new Set(['scene', 'encounter', 'section']);

/** Distinct compendium links ([[kind:slug|Name]]) in the Book text, package links excluded. */
export function bookCompendiumLinks(book: Book | undefined): { kind: string; slug: string }[] {
  const seen = new Map<string, { kind: string; slug: string }>();
  if (!book) return [];
  const scan = (text: string | undefined) => {
    if (!text) return;
    for (const m of text.matchAll(LINK_RE)) {
      if (PACKAGE_KINDS.has(m[1])) continue;
      seen.set(`${m[1]}:${m[2]}`, { kind: m[1], slug: m[2] });
    }
  };
  for (const s of book.sections) {
    for (const b of s.blocks) {
      if (b.type === 'markdown' || b.type === 'read_aloud') scan(b.md);
      else if (b.type === 'handout') scan(b.md);
    }
  }
  return [...seen.values()];
}

export interface ScenePreview {
  key: string;
  name: string;
  isStart: boolean;
  grid: string;
  cellSizePx: number;
  revealedCells: number;
  fogEnabled: boolean;
  visibleTokens: number;
  hiddenTokens: number;
  mapAsset: string;
  /** Segments, as the map stores them (a line of n points is n - 1 walls). */
  walls: number;
  doors: number;
  windows: number;
  lights: number;
  ambient: 'bright' | 'dim' | 'dark';
}

export function previewScenes(adventure: Adventure): ScenePreview[] {
  return adventure.scenes.map((sc) => {
    let visible = 0;
    let hidden = 0;
    for (const t of sc.tokens) {
      if (t.visible_to_players === true) visible += t.positions.length;
      else hidden += t.positions.length;
    }
    const segments = wallSegments(sc.walls);
    const count = (kind: string) => segments.filter((s) => s.kind === kind).length;
    return {
      key: sc.key,
      name: sc.name,
      isStart: sc.key === adventure.adventure.starting_scene,
      grid: `${sc.grid.cols} x ${sc.grid.rows}`,
      cellSizePx: sc.grid.cell_size_px,
      revealedCells: expandFog(sc.fog).length,
      fogEnabled: sc.fog.enabled,
      visibleTokens: visible,
      hiddenTokens: hidden,
      mapAsset: sc.map.asset,
      walls: count('wall'),
      doors: count('door'),
      windows: count('window'),
      lights: sc.lights?.length ?? 0,
      ambient: sc.lighting?.ambient ?? 'bright',
    };
  });
}

export function countTokenCopies(adventure: Adventure): number {
  return adventure.scenes.reduce((n, sc) => n + sc.tokens.reduce((m, t) => m + t.positions.length, 0), 0);
}

export interface ExistingInstall {
  version: string;
  /** adventure_objects of this install: "scene:capela", "token:capela/esqueletos-nave#1", "encounter:x". */
  objects: ReadonlySet<string>;
  /** Scene keys whose map the game master deleted. */
  deletedScenes: ReadonlySet<string>;
  bookVersion: string | null;
}

export interface InstallDiff {
  reinstall: boolean;
  newScenes: number;
  newTokens: number;
  newEncounters: number;
  alreadyScenes: number;
  alreadyTokens: number;
  deletedScenes: number;
  bookChange: 'new' | 'replaced' | 'same' | 'none';
  fromVersion: string | null;
  bookFromVersion: string | null;
}

export const objectId = (type: 'scene' | 'token' | 'encounter', key: string) => `${type}:${key}`;

/** Predicts what install_adventure will do, with the same keys the function uses. */
export function diffInstall(adventure: Adventure, book: Book | undefined, existing: ExistingInstall | null): InstallDiff {
  const diff: InstallDiff = {
    reinstall: existing !== null,
    newScenes: 0,
    newTokens: 0,
    newEncounters: 0,
    alreadyScenes: 0,
    alreadyTokens: 0,
    deletedScenes: 0,
    bookChange: book ? 'new' : 'none',
    fromVersion: existing?.version ?? null,
    bookFromVersion: existing?.bookVersion ?? null,
  };
  const has = (type: 'scene' | 'token' | 'encounter', key: string) => existing?.objects.has(objectId(type, key)) ?? false;
  for (const sc of adventure.scenes) {
    const sceneExists = has('scene', sc.key);
    if (sceneExists) diff.alreadyScenes++;
    else diff.newScenes++;
    if (sceneExists && existing?.deletedScenes.has(sc.key)) {
      diff.deletedScenes++;
      continue;
    }
    for (const t of sc.tokens) {
      for (let n = 1; n <= t.positions.length; n++) {
        if (has('token', tokenObjectKey(sc.key, t.key, n))) diff.alreadyTokens++;
        else diff.newTokens++;
      }
    }
  }
  for (const en of adventure.encounters ?? []) if (!has('encounter', en.key)) diff.newEncounters++;
  if (book && existing?.bookVersion != null) {
    diff.bookChange = existing.bookVersion === book.book.version ? 'same' : 'replaced';
  }
  return diff;
}

/** "2 new scenes, 5 new tokens, 1 already installed, Book 1.0.0 -> 1.1.0" */
export function describeDiff(d: InstallDiff, book: Book | undefined): string[] {
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const parts: string[] = [
    `${plural(d.newScenes, 'new scene')}`,
    `${plural(d.newTokens, 'new token')}`,
    `${plural(d.newEncounters, 'new encounter')}`,
  ];
  if (d.reinstall) {
    parts.push(`${plural(d.alreadyScenes - d.deletedScenes, 'scene')} already installed`);
    if (d.deletedScenes > 0) parts.push(`${plural(d.deletedScenes, 'scene')} deleted by you (not restored)`);
  }
  if (book) {
    if (d.bookChange === 'replaced') parts.push(`Book ${d.bookFromVersion} -> ${book.book.version}`);
    else if (d.bookChange === 'same') parts.push(`Book ${book.book.version} unchanged`);
    else parts.push(`Book ${book.book.version} (${book.sections.length} sections)`);
  }
  return parts;
}

/** Grid sanity shown next to a scene: the dimensions gridDimsFor gives for the map asset. */
export function gridMatchesAsset(
  adventure: Adventure,
  sceneKey: string,
): boolean {
  const sc = adventure.scenes.find((s) => s.key === sceneKey);
  const asset = sc && adventure.assets.find((a) => a.id === sc.map.asset);
  if (!sc || !asset) return false;
  const d = gridDimsFor(asset.width, asset.height, sc.grid.cell_size_px, sc.grid.offset_x_px, sc.grid.offset_y_px);
  return d.cols === sc.grid.cols && d.rows === sc.grid.rows;
}

/** Semver compared as integers (1.10.0 is higher than 1.9.0): negative, zero or positive. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

export interface InstallReport {
  install_id: string;
  starting_map_id: string | null;
  /** Wall segments and lights drawn on the maps (absent in the reply of a database without them). */
  placed?: { walls: number; lights: number };
  created: { scenes: number; tokens: number; encounters: number; sections: number };
  skipped: { scenes: number; tokens: number; encounters: number; deleted_by_dm: number };
  warnings: { code: string; path?: string; slug?: string; key?: string; from?: string; to?: string }[];
}

export function describeWarning(w: InstallReport['warnings'][number]): string {
  switch (w.code) {
    case 'monster_missing':
      return `${w.slug} is not in the compendium. The token was installed with the slug and gets its sheet when the monster pack is imported.`;
    case 'monster_pack_not_in_campaign':
      return `${w.slug} belongs to a pack that is not linked to this campaign. The token was installed without a sheet; link the pack in /admin/compendium.`;
    case 'scene_deleted_by_dm':
      return `${w.key ?? 'A scene'} was deleted from this campaign earlier and was not restored.`;
    case 'walls_kept':
      return `${w.key ?? 'A scene'} already has walls on its map, so the walls of this file were not added.`;
    case 'lights_kept':
      return `${w.key ?? 'A scene'} already has lights on its map, so the lights of this file were not added.`;
    case 'book_replaced':
      return `The Book was replaced (${w.from} to ${w.to}).`;
    case 'version_downgrade':
      return `This file is older (${w.to}) than what is installed (${w.from}). Only new scenes, tokens and encounters were added; the Book and the adventure details were left as they are.`;
    default:
      return w.code;
  }
}

/** Only for the "Next step" rail: a map installed from an adventure is already calibrated. */
export function isInstalledMap(map: { image_bucket?: string | null }): boolean {
  return map.image_bucket === ADVENTURE_BUCKET;
}

/**
 * Message for an install_adventure failure, or null when the generic one should be used. The database
 * refuses a package with `invalid adventure: <path>: <reason>`; that text is about the file, not about
 * the system, so it is safe and useful to show.
 */
export function describeInstallError(err: { message?: string; code?: string } | null | undefined): string | null {
  const message = err?.message ?? '';
  const m = /^invalid adventure: (.+)$/.exec(message);
  if (m) {
    return `The database refused this package at ${m[1]}. Run npm run adventure:validate on the file and fix what it reports, then try again.`;
  }
  if (/not the campaign dm/i.test(message)) return 'Only the game master of this campaign can install an adventure.';
  return null;
}
