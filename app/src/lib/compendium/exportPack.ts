import { TYPED_KINDS, type CompendiumKind } from './kinds'

export const PRIVATE_NOTICE = 'Private content. Do not commit this file.'

// Columns the database or the importer fills; they never belong in an importable record.
const DROPPED = new Set(['id', 'pack_id', 'created_by', 'created_at', 'updated_at', 'search'])
// Facet columns of the generic table: they are derived from the record when it is imported.
const FACETS = new Set(['subtype', 'parent_slug', 'level', 'rarity'])

function isEmpty(v: unknown): boolean {
  return v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0)
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/**
 * Inverse of `toRow`: turns stored rows into flat records the importer accepts
 * (and plans as unchanged). Empty values are left out; the importer fills them.
 */
export function rowsToExport(kind: CompendiumKind, rows: Record<string, unknown>[]): Record<string, unknown>[] {
  const typed = (TYPED_KINDS as readonly string[]).includes(kind)
  return rows.map((row) => {
    const out: Record<string, unknown> = {}
    if (typed) {
      // `kind` tells the importer which table the record belongs to (items already use `category` for something else).
      out.kind = kind
      for (const [k, v] of Object.entries(row)) {
        if (DROPPED.has(k) || k === 'kind' || isEmpty(v)) continue
        if (k === 'data' && isPlainObject(v) && Object.keys(v).length === 0) continue
        out[k] = v
      }
      return out
    }
    out.category = kind
    for (const [k, v] of Object.entries(row)) {
      if (DROPPED.has(k) || FACETS.has(k) || k === 'category' || k === 'data') continue
      if (isEmpty(v)) continue
      out[k === 'description_md' ? 'description' : k] = v
    }
    // The category fields were stored in `data`; the common columns win on a clash.
    if (isPlainObject(row.data)) {
      for (const [k, v] of Object.entries(row.data)) if (!(k in out)) out[k] = v
    }
    return out
  })
}

/** The file offered for download: `{"pack": "<slug>", "entries": [...]}`, named `<pack>-<kind>.json`. */
export function buildExportFile(
  pack: { slug: string; license: string },
  kind: CompendiumKind,
  rows: Record<string, unknown>[],
): { filename: string; json: string } {
  const isPrivate = pack.license === 'personal-copy' || pack.license === 'other'
  const body = {
    pack: pack.slug,
    ...(isPrivate ? { notice: PRIVATE_NOTICE } : {}),
    entries: rows,
  }
  return { filename: `${pack.slug}-${kind}.json`, json: JSON.stringify(body, null, 2) }
}
