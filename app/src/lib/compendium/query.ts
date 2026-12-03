import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'
import type { CompendiumEntryRow, CompendiumIndexRow, CompendiumPackRow } from '@/lib/compendium'
import { facetsToFilters, type FacetValue, type FilterContext } from './facets'
import { isCompendiumKind, tableOf, type CompendiumKind, type Edition, type EntryCategory } from './kinds'
import { buildPrefixQuery } from './search'

export const PAGE_SIZE = 50

type Client = SupabaseClient<Database>

// The four content tables share the common columns but not the rest, so the
// builder is used without row types here; callers narrow the rows they get.
/* eslint-disable @typescript-eslint/no-explicit-any */
type Builder = any

function from(supabase: Client, table: string): Builder {
  return (supabase as unknown as SupabaseClient<any, any, any>).from(table)
}

export async function searchKind(
  supabase: Client,
  a: { kind: CompendiumKind; text: string; facets: Record<string, FacetValue>; page: number; withCount: boolean } & FilterContext,
): Promise<{ rows: Record<string, unknown>[]; total: number | null }> {
  const table = tableOf(a.kind)
  let q: Builder = from(supabase, table)
  q = a.withCount ? q.select('*', { count: 'exact' }) : q.select('*')
  if (table === 'compendium_entries') q = q.eq('category', a.kind)

  const tsquery = buildPrefixQuery(a.text)
  if (tsquery) q = q.textSearch('search', tsquery, { config: 'simple' })

  for (const f of facetsToFilters(a.kind, a.facets, { packsByRuleset: a.packsByRuleset })) {
    if (f.op === 'eq') q = q.eq(f.column, f.value)
    else if (f.op === 'in') q = q.in(f.column, f.value)
    else if (f.op === 'contains') q = q.contains(f.column, f.value)
    else if (f.op === 'gte') q = q.gte(f.column, f.value)
    else q = q.lte(f.column, f.value)
  }

  if (a.kind === 'spell') q = q.order('level')
  q = q.order('name').order('slug')
  const start = Math.max(0, a.page) * PAGE_SIZE
  q = q.range(start, start + PAGE_SIZE - 1)

  const { data, error, count } = await q
  if (error) throw error
  return { rows: (data ?? []) as Record<string, unknown>[], total: a.withCount ? (count ?? null) : null }
}

export async function searchIndex(
  supabase: Client,
  a: { text: string; kinds: CompendiumKind[] | null; edition: Edition | null; limit: number },
): Promise<CompendiumIndexRow[]> {
  const tsquery = buildPrefixQuery(a.text)
  if (!tsquery) return []
  let q: Builder = from(supabase, 'compendium_index').select('*')
  q = q.textSearch('search', tsquery, { config: 'simple' })
  if (a.kinds && a.kinds.length > 0) q = q.in('kind', a.kinds)
  if (a.edition) q = q.eq('edition', a.edition)
  q = q.order('name').limit(a.limit)
  const { data, error } = await q
  if (error) throw error
  return (data ?? []) as CompendiumIndexRow[]
}

export async function fetchEntry(
  supabase: Client,
  kind: CompendiumKind,
  slug: string,
): Promise<Record<string, unknown> | null> {
  const table = tableOf(kind)
  let q: Builder = from(supabase, table).select('*')
  if (table === 'compendium_entries') q = q.eq('category', kind)
  const { data, error } = await q.eq('slug', slug).maybeSingle()
  if (error) throw error
  return (data as Record<string, unknown> | null) ?? null
}

export async function fetchEntriesBySlugs(
  supabase: Client,
  category: EntryCategory,
  slugs: string[],
): Promise<Map<string, CompendiumEntryRow>> {
  const map = new Map<string, CompendiumEntryRow>()
  if (slugs.length === 0) return map
  const { data, error } = await from(supabase, 'compendium_entries')
    .select('*')
    .eq('category', category)
    .in('slug', slugs)
  if (error) throw error
  for (const row of (data ?? []) as CompendiumEntryRow[]) map.set(row.slug, row)
  return map
}

export async function fetchPacks(supabase: Client): Promise<CompendiumPackRow[]> {
  const { data, error } = await from(supabase, 'compendium_packs').select('*').order('name')
  if (error) throw error
  return (data ?? []) as CompendiumPackRow[]
}

/** Subclasses of a class (rows of the generic table, by `parent_slug`). */
export async function fetchSubclasses(supabase: Client, classSlug: string): Promise<{ slug: string; name: string }[]> {
  const { data, error } = await from(supabase, 'compendium_entries')
    .select('slug, name')
    .eq('category', 'subclass')
    .eq('parent_slug', classSlug)
    .order('name')
  if (error) throw error
  return (data ?? []) as { slug: string; name: string }[]
}

/** The entry whose name is exactly `name` (any kind), for `[[Name]]` links. Null when there is none. */
export async function findEntryByName(supabase: Client, name: string): Promise<{ kind: CompendiumKind; slug: string } | null> {
  const hits = await searchIndex(supabase, { text: name, kinds: null, edition: null, limit: 10 })
  const exact = hits.find((h) => (h.name ?? '').toLowerCase() === name.trim().toLowerCase())
  return exact?.kind && exact.slug && isCompendiumKind(exact.kind) ? { kind: exact.kind, slug: exact.slug } : null
}
