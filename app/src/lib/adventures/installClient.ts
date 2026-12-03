import type { SupabaseClient } from '@supabase/supabase-js';
import {
  ADVENTURE_BUCKET,
  type ExistingInstall,
  type InstallReport,
  type MonsterPreviewRow,
  type UploadedAsset,
  buildRpcArgs,
  buildUploads,
  monsterSlugs,
  objectId,
} from './install';
import {
  type CompendiumRef,
  type CompendiumRefs,
  type MissingReport,
  type PackInfo,
  type RefFact,
  type RefStatus,
  TYPED_TABLE,
  buildMissingReport,
  classifyRef,
  collectCompendiumRefs,
  slugsByKind,
} from './compendiumRefs';
import type { Adventure, Book } from './schemas';
import { type ValidationResult, validatePackage } from './validate';
import { readDndmod } from './zip';
import type { PackageFiles } from './zip';
import type { Issue } from './messages';
import { LIBRARY_BUCKET, type LibraryEntry, type LibraryRowInput, checkDownloaded, checkDownloadedFile } from './library';

/** Browser side of the installer: reads the file, asks the database what exists, uploads, installs. */

export interface LoadedFile {
  files: PackageFiles;
  result: ValidationResult;
  zipIssues: Issue[];
}

/** Unzips and validates a .dndmod entirely in the browser; nothing leaves the machine. */
export async function loadDndmod(file: File): Promise<LoadedFile> {
  return loadDndmodBytes(new Uint8Array(await file.arrayBuffer()));
}

/** The same for bytes already in memory (a package downloaded from the library). */
export function loadDndmodBytes(bytes: Uint8Array): LoadedFile {
  const { files, issues: zipIssues } = readDndmod(bytes);
  const result = validatePackage(files);
  return { files, result, zipIssues };
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashAssets(adventure: Adventure, files: PackageFiles): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const a of adventure.assets) {
    const bytes = files.get(a.path);
    if (!bytes) throw new Error(`missing image ${a.path}`);
    out.set(a.id, await sha256Hex(bytes));
  }
  return out;
}

const chunk = <T,>(items: T[], size: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
};

export interface PreviewContext {
  monsters: MonsterPreviewRow[];
  /** Everything the package references in the compendium that the game master cannot use as is. */
  missing: MissingReport;
  existing: ExistingInstall | null;
}

/**
 * Asks the compendium about every referenced slug with the game master's own session, so the answer
 * follows RLS: only packs the game master can read count (public, or linked to one of their campaigns).
 * A slug whose pack is readable but not public and not linked to THIS campaign is `pack_not_linked`.
 */
export async function loadRefStatuses(
  supabase: SupabaseClient,
  campaignId: string,
  refs: CompendiumRefs,
): Promise<(ref: CompendiumRef) => RefStatus> {
  const facts = new Map<string, RefFact>();
  for (const [kind, slugs] of slugsByKind(refs)) {
    const table = TYPED_TABLE[kind] ?? 'compendium_entries';
    for (const part of chunk(slugs, 100)) {
      let q = supabase.from(table).select(table === 'compendium_entries' ? 'slug, pack_id, category' : 'slug, pack_id').in('slug', part);
      if (table === 'compendium_entries') q = q.eq('category', kind);
      const { data, error } = await q;
      if (error) throw error;
      for (const r of (data ?? []) as unknown as { slug: string; pack_id: string }[]) facts.set(`${kind}:${r.slug}`, r);
    }
  }
  const packIds = [...new Set([...facts.values()].map((f) => f.pack_id))];
  const packs = new Map<string, PackInfo>();
  for (const part of chunk(packIds, 100)) {
    const { data } = await supabase.from('compendium_packs').select('id, visibility').in('id', part);
    for (const p of data ?? []) packs.set(p.id as string, p as PackInfo);
  }
  const { data: links } = await supabase.from('compendium_pack_campaigns').select('pack_id').eq('campaign_id', campaignId);
  const linked = new Set((links ?? []).map((l) => l.pack_id as string));
  return (ref) => classifyRef(facts.get(`${ref.kind}:${ref.slug}`), packs, linked);
}

/** Everything the preview needs from the database, read with the game master's own session. */
export async function loadPreviewContext(
  supabase: SupabaseClient,
  campaignId: string,
  adventure: Adventure,
  book: Book | undefined,
): Promise<PreviewContext> {
  const refs = collectCompendiumRefs(adventure, book);
  const statusOf = await loadRefStatuses(supabase, campaignId, refs);
  const missing = buildMissingReport(refs, statusOf);
  const slugCounts = monsterSlugs(adventure);
  const monsterRows: MonsterPreviewRow[] = [...slugCounts.keys()].map((slug) => ({
    slug,
    tokens: slugCounts.get(slug) ?? 0,
    status: statusOf({ kind: 'monster', slug, uses: [] }),
  }));

  // Re-install: what this campaign already has from this adventure.
  const { data: install } = await supabase
    .from('adventure_installs')
    .select('id, version')
    .eq('campaign_id', campaignId)
    .eq('adventure_slug', adventure.adventure.slug)
    .maybeSingle();
  let existing: ExistingInstall | null = null;
  if (install) {
    const objects = new Set<string>();
    const sceneTargets = new Map<string, string>();
    for (let from = 0; ; from += 1000) {
      const { data } = await supabase
        .from('adventure_objects')
        .select('object_type, source_key, target_id')
        .eq('install_id', install.id)
        .order('source_key')
        .range(from, from + 999);
      for (const o of data ?? []) {
        objects.add(objectId(o.object_type as 'scene' | 'token' | 'encounter', o.source_key as string));
        if (o.object_type === 'scene') sceneTargets.set(o.source_key as string, o.target_id as string);
      }
      if (!data || data.length < 1000) break;
    }
    const deletedScenes = new Set<string>();
    if (sceneTargets.size) {
      const { data: maps } = await supabase.from('maps').select('id').in('id', [...sceneTargets.values()]);
      const alive = new Set((maps ?? []).map((m) => m.id as string));
      for (const [key, id] of sceneTargets) if (!alive.has(id)) deletedScenes.add(key);
    }
    let bookVersion: string | null = null;
    if (book) {
      const { data: b } = await supabase
        .from('books')
        .select('version')
        .eq('campaign_id', campaignId)
        .eq('slug', book.book.slug)
        .maybeSingle();
      bookVersion = (b?.version as string | undefined) ?? null;
    }
    existing = { version: install.version as string, objects, deletedScenes, bookVersion };
  }
  return { monsters: monsterRows, missing, existing };
}

export interface UploadProgress {
  done: number;
  total: number;
  name: string;
}

/**
 * Sends every image to the private bucket under its hash. An object that already exists (same hash:
 * a retry, or the same image used twice) counts as sent. Stops at the first real failure; images
 * already sent are reused by the next attempt.
 */
export async function uploadAssets(
  supabase: SupabaseClient,
  adventure: Adventure,
  files: PackageFiles,
  uploads: UploadedAsset[],
  onProgress: (p: UploadProgress) => void,
): Promise<{ error: { message?: string; code?: string; statusCode?: string } | null }> {
  const byId = new Map(adventure.assets.map((a) => [a.id, a]));
  const sent = new Set<string>();
  let done = 0;
  for (const u of uploads) {
    const asset = byId.get(u.id)!;
    onProgress({ done, total: uploads.length, name: asset.path });
    if (!sent.has(u.storage_path)) {
      const bytes = files.get(asset.path)!;
      const { error } = await supabase.storage
        .from(ADVENTURE_BUCKET)
        .upload(u.storage_path, new Blob([bytes as BlobPart], { type: asset.media_type }), {
          contentType: asset.media_type,
          upsert: false,
        });
      const e = error as { message?: string; statusCode?: string; error?: string } | null;
      const exists = !!e && (e.statusCode === '409' || e.error === 'Duplicate' || /already exists/i.test(e.message ?? ''));
      if (error && !exists) return { error: error as { message?: string; code?: string } };
      sent.add(u.storage_path);
    }
    done++;
  }
  onProgress({ done, total: uploads.length, name: '' });
  return { error: null };
}

export async function callInstall(
  supabase: SupabaseClient,
  campaignId: string,
  adventure: Adventure,
  book: Book | undefined,
  uploads: UploadedAsset[],
): Promise<{ report: InstallReport | null; error: { message?: string; code?: string } | null }> {
  const { data, error } = await supabase.rpc('install_adventure', buildRpcArgs(campaignId, adventure, book, uploads));
  return { report: error ? null : (data as unknown as InstallReport), error };
}

export { buildUploads };

/**
 * Library: downloads a package with the game master's own session (the storage policy lets a
 * game master read an object only when a library row points at it), checks it is the file the row
 * describes, then validates it exactly like an uploaded file. Nothing is saved anywhere.
 */
export async function loadFromLibrary(
  supabase: SupabaseClient,
  entry: Pick<LibraryEntry, 'slug' | 'version' | 'package_path' | 'package_sha256' | 'package_bytes'>,
): Promise<{ loaded: LoadedFile | null; error: { message?: string; code?: string; statusCode?: string } | null; mismatch: string | null }> {
  const { data, error } = await supabase.storage.from(LIBRARY_BUCKET).download(entry.package_path);
  if (error || !data) return { loaded: null, error: (error as { message?: string }) ?? { message: 'empty' }, mismatch: null };
  // Size first (cheap), then the hash, and only then unzip and parse: a swapped or truncated file
  // never reaches the zip reader.
  const sizeMismatch = checkDownloadedFile(entry, data.size, null);
  if (sizeMismatch) return { loaded: null, error: null, mismatch: sizeMismatch };
  const bytes = new Uint8Array(await data.arrayBuffer());
  const sha = await sha256Hex(bytes);
  const fileMismatch = checkDownloadedFile(entry, bytes.length, sha);
  if (fileMismatch) return { loaded: null, error: null, mismatch: fileMismatch };
  let loaded: LoadedFile;
  try {
    loaded = loadDndmodBytes(bytes);
  } catch {
    return { loaded: null, error: null, mismatch: 'The package in the library cannot be read. Ask the site owner to upload it again.' };
  }
  const mismatch = checkDownloaded(entry, loaded.result.adventure);
  return { loaded: mismatch ? null : loaded, error: null, mismatch };
}

/**
 * Admin: sends the package object, then writes the library row (upsert by slug). An object that
 * already exists (same hash) counts as sent. When a version replaced another, the old object is
 * removed last, so a failure never leaves the row pointing at nothing.
 */
export async function saveToLibrary(
  supabase: SupabaseClient,
  file: File,
  row: LibraryRowInput,
  previousPath: string | null,
): Promise<{
  error: { message?: string; code?: string; statusCode?: string } | null;
  /** The row is saved but the previous version's object could not be removed (it is kept, unreachable by game masters). */
  cleanupError?: { message?: string; code?: string; statusCode?: string } | null;
}> {
  const { error: upError } = await supabase.storage.from(LIBRARY_BUCKET).upload(row.package_path, new Blob([file], { type: 'application/zip' }), {
    contentType: 'application/zip',
    upsert: false,
  });
  const e = upError as { message?: string; statusCode?: string; error?: string } | null;
  const exists = !!e && (e.statusCode === '409' || e.error === 'Duplicate' || /already exists/i.test(e.message ?? ''));
  if (upError && !exists) return { error: upError as { message?: string } };
  const { error: rowError } = await supabase.from('adventure_library').upsert(row, { onConflict: 'slug' });
  if (rowError) return { error: rowError };
  if (previousPath && previousPath !== row.package_path) {
    const { error: removeError } = await supabase.storage.from(LIBRARY_BUCKET).remove([previousPath]);
    if (removeError) {
      console.error('adventure library: could not remove the previous package object', previousPath, removeError);
      return { error: null, cleanupError: removeError as { message?: string } };
    }
  }
  return { error: null, cleanupError: null };
}

/** Admin: removes the object first (a failure keeps the row), then the row. */
export async function removeFromLibrary(
  supabase: SupabaseClient,
  entry: Pick<LibraryEntry, 'id' | 'package_path'>,
): Promise<{ error: { message?: string; code?: string } | null }> {
  const { error: objError } = await supabase.storage.from(LIBRARY_BUCKET).remove([entry.package_path]);
  if (objError) return { error: objError as { message?: string } };
  const { error } = await supabase.from('adventure_library').delete().eq('id', entry.id);
  return { error };
}
