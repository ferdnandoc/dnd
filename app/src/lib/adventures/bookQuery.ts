/**
 * Reads of the Book panel (phase A3). Game master only: every table here has a DM-only policy, and
 * the panel that calls these functions is never rendered for a player, so no request is made.
 * Nothing in this file writes.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/database.types';
import { buildPrefixQuery } from '@/lib/compendium/search';
import type { BookBlockRow, SectionHead } from './book';

type Client = SupabaseClient<Database>;

export type BookInfo = {
  id: string;
  install_id: string;
  slug: string;
  title: string;
  version: string;
};

export type SceneMap = { id: string; name: string };

export type SectionBody = SectionHead & { blocks: BookBlockRow[] };

const HEAD_COLUMNS = 'section_key, position, level, title, scene_key';
export const SEARCH_LIMIT = 20;
export const SIGNED_SECONDS = 60 * 60;

export async function fetchBooks(supabase: Client, campaignId: string): Promise<BookInfo[]> {
  const { data, error } = await supabase
    .from('books')
    .select('id, install_id, slug, title, version')
    .eq('campaign_id', campaignId)
    .order('title');
  if (error) throw error;
  return data ?? [];
}

/** The index: every section without its blocks (small, the text is read one section at a time). */
export async function fetchSectionHeads(supabase: Client, bookId: string): Promise<SectionHead[]> {
  const { data, error } = await supabase
    .from('book_sections')
    .select(HEAD_COLUMNS)
    .eq('book_id', bookId)
    .order('position')
    .limit(1000);
  if (error) throw error;
  return data ?? [];
}

export async function fetchSection(supabase: Client, bookId: string, sectionKey: string): Promise<SectionBody | null> {
  const { data, error } = await supabase
    .from('book_sections')
    .select(`${HEAD_COLUMNS}, blocks`)
    .eq('book_id', bookId)
    .eq('section_key', sectionKey)
    .maybeSingle();
  if (error) throw error;
  return data ? { ...data, blocks: data.blocks as unknown as BookBlockRow[] } : null;
}

/** Prefix search on the generated tsvector (title and every block), best matches first. */
export async function searchSections(supabase: Client, bookId: string, text: string): Promise<SectionBody[]> {
  const tsquery = buildPrefixQuery(text);
  if (!tsquery) return [];
  const { data, error } = await supabase
    .from('book_sections')
    .select(`${HEAD_COLUMNS}, blocks`)
    .eq('book_id', bookId)
    .textSearch('search', tsquery, { config: 'simple' })
    .order('position')
    .limit(SEARCH_LIMIT);
  if (error) throw error;
  return (data ?? []).map((r) => ({ ...r, blocks: r.blocks as unknown as BookBlockRow[] }));
}

/**
 * Scene key to the installed map, for the links of the Book. A scene whose map the game master
 * deleted is left out ("Not installed").
 */
export async function fetchSceneMaps(supabase: Client, installId: string): Promise<Record<string, SceneMap>> {
  const { data, error } = await supabase
    .from('adventure_objects')
    .select('source_key, target_id')
    .eq('install_id', installId)
    .eq('object_type', 'scene');
  if (error) throw error;
  const rows = data ?? [];
  if (rows.length === 0) return {};
  const { data: maps, error: mapsError } = await supabase
    .from('maps')
    .select('id, name')
    .in(
      'id',
      rows.map((r) => r.target_id),
    );
  if (mapsError) throw mapsError;
  const alive = new Map((maps ?? []).map((m) => [m.id, m.name]));
  const out: Record<string, SceneMap> = {};
  for (const r of rows) {
    const name = alive.get(r.target_id);
    if (name !== undefined) out[r.source_key] = { id: r.target_id, name };
  }
  return out;
}

/** Asset id of the package to its private storage path (kept on the install by the installer). */
export async function fetchAssetPaths(supabase: Client, installId: string): Promise<Record<string, string>> {
  const { data, error } = await supabase.from('adventure_installs').select('assets').eq('id', installId).single();
  if (error) throw error;
  const out: Record<string, string> = {};
  const list = Array.isArray(data.assets) ? data.assets : [];
  for (const a of list) {
    if (a && typeof a === 'object' && !Array.isArray(a) && typeof a.id === 'string' && typeof a.storage_path === 'string') {
      out[a.id] = a.storage_path;
    }
  }
  return out;
}

/** A one hour signed URL of an image of the private bucket, or null when it cannot be signed. */
export async function signBookImage(supabase: Client, path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from('adventure-assets').createSignedUrl(path, SIGNED_SECONDS);
  return error || !data ? null : data.signedUrl;
}
