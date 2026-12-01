import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'
import { IMPORT_PART_SIZE, partsOf, type ExistingRow, type ImportPlan } from './importPlan'
import { TYPED_KINDS, isCompendiumKind, tableOf, type CompendiumKind } from './kinds'

type Client = SupabaseClient<Database>
// The table is picked at run time, so queries go through an untyped view of the client.
type LooseClient = SupabaseClient<any, any, any>
const loose = (c: Client) => c as unknown as LooseClient
type Table = ReturnType<typeof tableOf>

// A GET request puts the values in the URL, so a part is also capped by size.
const MAX_QUERY_CHARS = 6000
// A write request carries the rows in the body; keep each one well under the gateway limits.
const MAX_WRITE_BYTES = 2_000_000

function chunkStrings(values: string[], maxCount: number, maxChars: number): string[][] {
  const out: string[][] = []
  let cur: string[] = []
  let chars = 0
  for (const v of values) {
    if (cur.length > 0 && (cur.length >= maxCount || chars + v.length + 1 > maxChars)) {
      out.push(cur)
      cur = []
      chars = 0
    }
    cur.push(v)
    chars += v.length + 1
  }
  if (cur.length > 0) out.push(cur)
  return out
}

function asRow(v: unknown): Record<string, unknown> {
  return v as Record<string, unknown>
}

/** Rows that already hold the given slugs, one query per part of up to 200 slugs. */
export async function fetchExisting(supabase: Client, lookup: Map<CompendiumKind, string[]>): Promise<ExistingRow[]> {
  const out: ExistingRow[] = []
  for (const [kind, slugs] of lookup) {
    const table = tableOf(kind)
    for (const part of chunkStrings(slugs, IMPORT_PART_SIZE, MAX_QUERY_CHARS)) {
      let q = loose(supabase).from(table).select('*').in('slug', part)
      if (table === 'compendium_entries') q = q.eq('category', kind)
      const { data, error } = await q
      if (error) throw new Error(error.message)
      for (const r of (data ?? []) as unknown[]) {
        const row = asRow(r)
        out.push({
          kind: table === 'compendium_entries' ? (row.category as CompendiumKind) : kind,
          slug: String(row.slug),
          pack_id: String(row.pack_id),
          name: String(row.name),
          edition: String(row.edition),
          row,
        })
      }
    }
  }
  return out
}

/** `\` and the ilike wildcards, escaped so a name matches only itself. */
function escapeIlike(name: string): string {
  return name.replace(/[\\%_]/g, (c) => `\\${c}`)
}

/** A value inside a PostgREST `or=(...)` list: quoted, with `\` and `"` escaped. */
function quoteFilterValue(v: string): string {
  return `"${v.replace(/[\\"]/g, (c) => `\\${c}`)}"`
}

/**
 * Rows with the same name as an incoming record (any slug), to warn about
 * possible duplicates. Only the typed tables and the generic one of the kinds
 * present are read. The rows carry no full record.
 */
export async function fetchExistingByNames(supabase: Client, kinds: CompendiumKind[], names: string[]): Promise<ExistingRow[]> {
  const unique = [...new Set(names)]
  const typed = TYPED_KINDS.filter((k) => kinds.includes(k))
  const generic = kinds.filter((k) => !(TYPED_KINDS as readonly string[]).includes(k))
  const targets: { table: Table; kind: CompendiumKind | null }[] = [
    ...typed.map((k) => ({ table: tableOf(k), kind: k as CompendiumKind | null })),
    ...(generic.length > 0 ? [{ table: 'compendium_entries' as Table, kind: null }] : []),
  ]
  const out: ExistingRow[] = []
  for (const { table, kind } of targets) {
    const columns = table === 'compendium_entries' ? 'slug,name,pack_id,edition,category' : 'slug,name,pack_id,edition'
    for (const part of chunkStrings(unique, IMPORT_PART_SIZE, MAX_QUERY_CHARS)) {
      const filter = part.map((n) => `name.ilike.${quoteFilterValue(escapeIlike(n))}`).join(',')
      let q = loose(supabase).from(table).select(columns).or(filter).limit(1000)
      if (table === 'compendium_entries') q = q.in('category', generic)
      const { data, error } = await q
      if (error) throw new Error(error.message)
      for (const r of (data ?? []) as unknown[]) {
        const row = asRow(r)
        const rowKind = kind ?? (isCompendiumKind(row.category) ? row.category : null)
        if (!rowKind) continue
        out.push({
          kind: rowKind,
          slug: String(row.slug),
          pack_id: String(row.pack_id),
          name: String(row.name),
          edition: String(row.edition),
          row: {},
        })
      }
    }
  }
  return out
}

function rowParts(rows: Record<string, unknown>[]): Record<string, unknown>[][] {
  const out: Record<string, unknown>[][] = []
  for (const part of partsOf(rows, IMPORT_PART_SIZE)) {
    let cur: Record<string, unknown>[] = []
    let bytes = 0
    for (const r of part) {
      const size = JSON.stringify(r).length
      if (cur.length > 0 && bytes + size > MAX_WRITE_BYTES) {
        out.push(cur)
        cur = []
        bytes = 0
      }
      cur.push(r)
      bytes += size
    }
    if (cur.length > 0) out.push(cur)
  }
  return out
}

/**
 * Saves the `new` and `update` records, table by table, in parts of up to 200
 * (smaller when the rows are large), one part after the other. Stops at the
 * first failure. `onProgress` reports finished parts.
 */
export async function writePlan(
  supabase: Client,
  plan: ImportPlan,
  onProgress: (done: number, total: number) => void,
): Promise<{ saved: number; error: { part: number; total: number; message: string } | null }> {
  const byTable = new Map<Table, Record<string, unknown>[]>()
  for (const r of plan.records) {
    if ((r.status !== 'new' && r.status !== 'update') || !r.row || !r.kind) continue
    const table = tableOf(r.kind)
    if (!byTable.has(table)) byTable.set(table, [])
    byTable.get(table)!.push(r.row)
  }
  const jobs = [...byTable].flatMap(([table, rows]) => rowParts(rows).map((rows) => ({ table, rows })))
  const total = jobs.length

  let saved = 0
  for (let i = 0; i < jobs.length; i++) {
    const { table, rows } = jobs[i]
    const onConflict = table === 'compendium_entries' ? 'category,slug' : 'slug'
    let message: string | null = null
    try {
      // defaultToNull false: a column missing from a record takes its default, not null.
      const { error } = await loose(supabase).from(table).upsert(rows, { onConflict, defaultToNull: false })
      if (error) message = error.message
    } catch (err) {
      message = (err as Error).message
    }
    if (message !== null) return { saved, error: { part: i + 1, total, message } }
    saved += rows.length
    onProgress(i + 1, total)
  }
  return { saved, error: null }
}
