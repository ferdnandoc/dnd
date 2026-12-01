import { isCompendiumKind, type CompendiumKind, type Edition } from './kinds'
import { SCHEMAS, toRow } from './registry'
import './schemas/all'
import { formatZodIssues } from './schemas/base'
import { normalizeName, slugForRecord, slugProblems } from './slugRules'

export const IMPORT_MAX_BYTES = 10 * 1024 * 1024
export const IMPORT_MAX_RECORDS = 5000
export const IMPORT_PART_SIZE = 200

export type PackInfo = { id: string; slug: string; slug_prefix: string; edition: Edition }
export type ExistingRow = {
  kind: CompendiumKind
  slug: string
  pack_id: string
  name: string
  edition: string
  row: Record<string, unknown>
}
export type RecordStatus = 'new' | 'update' | 'unchanged' | 'invalid' | 'conflict'
export type PlannedRecord = {
  index: number
  kind: CompendiumKind | null
  slug: string | null
  name: string | null
  status: RecordStatus
  errors: string[]
  warnings: string[]
  row: Record<string, unknown> | null
  movesFromPack: string | null
}
export type ImportPlan = {
  records: PlannedRecord[]
  counts: Record<RecordStatus, number> & { warnings: number }
}
export type ExtractedRecord = {
  /** Position in the file, starting at 1 (shown to the admin as `#n`). */
  index: number
  kind: CompendiumKind | null
  value: Record<string, unknown>
  /** The file item was not a JSON object. */
  notObject?: true
}

const TOO_LARGE = 'File too large. Split it into files of up to 10 MB.'
const TOO_MANY = `Too many records. Split it into files of up to ${IMPORT_MAX_RECORDS} records.`
const BAD_SHAPE = 'Expected a JSON array or an object with "entries".'

// Top-level keys of the old format ({"spells": [...]}) and the kind each one means.
const KEYED: [string, CompendiumKind][] = [
  ['monsters', 'monster'],
  ['spells', 'spell'],
  ['items', 'item'],
]

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

export function extractRecords(
  text: string,
  byteLength: number,
  defaultKind: CompendiumKind | null,
): { records: ExtractedRecord[]; fatal: string | null } {
  const fail = (fatal: string) => ({ records: [], fatal })
  if (byteLength > IMPORT_MAX_BYTES) return fail(TOO_LARGE)

  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch (err) {
    return fail(`Invalid JSON: ${(err as Error).message}`)
  }

  const items: { item: unknown; keyKind: CompendiumKind | null }[] = []
  if (Array.isArray(parsed)) {
    for (const item of parsed) items.push({ item, keyKind: null })
  } else if (isPlainObject(parsed)) {
    let found = false
    for (const [key, kind] of KEYED) {
      const list = parsed[key]
      if (Array.isArray(list)) {
        found = true
        for (const item of list) items.push({ item, keyKind: kind })
      }
    }
    if (Array.isArray(parsed.entries)) {
      found = true
      for (const item of parsed.entries) items.push({ item, keyKind: null })
    }
    if (!found) return fail(BAD_SHAPE)
  } else {
    return fail(BAD_SHAPE)
  }
  if (items.length > IMPORT_MAX_RECORDS) return fail(TOO_MANY)

  const records = items.map(({ item, keyKind }, i): ExtractedRecord => {
    if (!isPlainObject(item)) return { index: i + 1, kind: keyKind ?? defaultKind, value: {}, notObject: true }
    const own = [item.category, item.kind].find(isCompendiumKind)
    return { index: i + 1, kind: own ?? keyKind ?? defaultKind, value: item }
  })
  return { records, fatal: null }
}

function recordEdition(value: Record<string, unknown>, pack: PackInfo): Edition {
  return value.edition === '2024' || value.edition === '2014' ? value.edition : pack.edition
}

function nameOf(value: Record<string, unknown>): string | null {
  return typeof value.name === 'string' && value.name.trim() !== '' ? value.name.trim() : null
}

function slugOf(value: Record<string, unknown>, name: string, pack: PackInfo): string {
  const explicit = typeof value.slug === 'string' && value.slug !== '' ? value.slug : undefined
  return slugForRecord(name, explicit, pack, recordEdition(value, pack))
}

function relationsOf(value: Record<string, unknown>): { kind: CompendiumKind; slug: string }[] {
  if (!Array.isArray(value.relations)) return []
  const out: { kind: CompendiumKind; slug: string }[] = []
  for (const r of value.relations) {
    if (isPlainObject(r) && isCompendiumKind(r.kind) && typeof r.slug === 'string') {
      out.push({ kind: r.kind, slug: r.slug })
    }
  }
  return out
}

/**
 * Slugs to read from the database before planning: the slug of each record (to
 * tell new from update and to find conflicts) and the targets of its relations
 * (to warn about missing references).
 */
export function slugsToLookup(records: ExtractedRecord[], pack: PackInfo): Map<CompendiumKind, string[]> {
  const sets = new Map<CompendiumKind, Set<string>>()
  const add = (kind: CompendiumKind, slug: string) => {
    if (!sets.has(kind)) sets.set(kind, new Set())
    sets.get(kind)!.add(slug)
  }
  for (const r of records) {
    if (!r.kind || r.notObject) continue
    const name = nameOf(r.value)
    if (!name) continue
    add(r.kind, slugOf(r.value, name, pack))
    for (const rel of relationsOf(r.value)) add(rel.kind, rel.slug)
  }
  return new Map([...sets].map(([k, s]) => [k, [...s]]))
}

/** Deep equality with keys in any order, where `null` and an absent key are the same. */
export function stableEqual(a: unknown, b: unknown): boolean {
  if (a === null || a === undefined) return b === null || b === undefined
  if (b === null || b === undefined) return false
  if (Array.isArray(a)) {
    return Array.isArray(b) && a.length === b.length && a.every((v, i) => stableEqual(v, b[i]))
  }
  if (isPlainObject(a)) {
    if (!isPlainObject(b)) return false
    const keys = new Set([...Object.keys(a), ...Object.keys(b)])
    for (const k of keys) if (!stableEqual(a[k], b[k])) return false
    return true
  }
  return a === b
}

const IGNORED_ON_COMPARE = new Set(['created_by', 'updated_at'])

/**
 * An upsert only writes the columns the new row carries, so the row is
 * unchanged when each of those columns already holds the same value. Columns
 * the database fills by itself (id, search, defaults) are not compared.
 */
function sameAsStored(row: Record<string, unknown>, stored: Record<string, unknown>): boolean {
  for (const [k, v] of Object.entries(row)) {
    if (IGNORED_ON_COMPARE.has(k)) continue
    if (!stableEqual(v, stored[k])) return false
  }
  return true
}

function listIndexes(indexes: number[]): string {
  const tags = indexes.map((i) => `#${i}`)
  return tags.length <= 2 ? tags.join(' and ') : `${tags.slice(0, -1).join(', ')} and ${tags[tags.length - 1]}`
}

export function planImport(a: {
  records: ExtractedRecord[]
  pack: PackInfo
  existing: ExistingRow[]
  allowMove: boolean
  userId: string
  now: string
}): ImportPlan {
  const { pack, allowMove } = a
  const key = (kind: string, slug: string) => `${kind}|${slug}`

  const stored = new Map<string, ExistingRow>()
  const byName = new Map<string, { slug: string }[]>()
  const nameKey = (kind: string, name: string, edition: string) => `${kind}|${normalizeName(name)}|${edition}`
  for (const e of a.existing) {
    stored.set(key(e.kind, e.slug), e)
    const nk = nameKey(e.kind, e.name, e.edition)
    if (!byName.has(nk)) byName.set(nk, [])
    byName.get(nk)!.push({ slug: e.slug })
  }

  // Pass 1: per-record checks that need nothing from the other records.
  type Step = { planned: PlannedRecord; parsed: Record<string, unknown> | null; edition: Edition }
  const steps: Step[] = a.records.map((r) => {
    const planned: PlannedRecord = {
      index: r.index,
      kind: r.kind,
      slug: null,
      name: null,
      status: 'invalid',
      errors: [],
      warnings: [],
      row: null,
      movesFromPack: null,
    }
    const step: Step = { planned, parsed: null, edition: recordEdition(r.value, pack) }
    if (r.notObject) {
      planned.errors.push('Not an object')
      return step
    }
    if (!r.kind) {
      planned.errors.push('Unknown category')
      return step
    }
    const schema = SCHEMAS[r.kind]
    if (!schema) {
      planned.errors.push('Category not supported yet')
      return step
    }
    const name = nameOf(r.value)
    if (!name) {
      planned.errors.push('Missing "name"')
      return step
    }
    planned.name = name
    const slug = slugOf(r.value, name, pack)
    planned.slug = slug
    planned.errors.push(...slugProblems(slug, pack))
    // The record's edition (or the pack's) is passed along: some schemas change their rules by edition.
    const res = schema.safeParse({ ...r.value, slug, edition: step.edition })
    if (res.success) step.parsed = res.data as Record<string, unknown>
    else planned.errors.push(...formatZodIssues(res.error))
    return step
  })

  // Duplicate slugs inside the file.
  const groups = new Map<string, number[]>()
  for (const s of steps) {
    if (!s.planned.kind || !s.planned.slug) continue
    const k = key(s.planned.kind, s.planned.slug)
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k)!.push(s.planned.index)
  }
  for (const s of steps) {
    if (!s.planned.kind || !s.planned.slug) continue
    const g = groups.get(key(s.planned.kind, s.planned.slug))!
    if (g.length > 1) s.planned.errors.unshift(`Duplicate slug in file (records ${listIndexes(g)})`)
  }

  // Names and slugs of the valid records, for the possible-duplicate warning and the references.
  const inFile = new Map<string, { slug: string; index: number }[]>()
  const fileSlugs = new Set<string>()
  for (const s of steps) {
    const p = s.planned
    if (!p.kind || !p.slug || !p.name) continue
    fileSlugs.add(key(p.kind, p.slug))
    if (p.errors.length > 0) continue
    const nk = nameKey(p.kind, p.name, s.edition)
    if (!inFile.has(nk)) inFile.set(nk, [])
    inFile.get(nk)!.push({ slug: p.slug, index: p.index })
  }

  const byIndex = new Map(a.records.map((r) => [r.index, r]))

  // Pass 2: status against the database, and warnings.
  for (const s of steps) {
    const p = s.planned
    if (p.errors.length > 0 || !s.parsed || !p.kind || !p.slug || !p.name) continue

    const row = toRow(p.kind, s.parsed, { id: pack.id, edition: pack.edition }, a.userId, a.now)
    p.row = row
    const old = stored.get(key(p.kind, p.slug))
    if (!old) {
      p.status = 'new'
    } else if (old.pack_id !== pack.id) {
      p.movesFromPack = old.pack_id
      p.status = allowMove ? 'update' : 'conflict'
    } else {
      p.status = sameAsStored(row, old.row) ? 'unchanged' : 'update'
    }

    const nk = nameKey(p.kind, p.name, s.edition)
    const others = [
      ...(byName.get(nk) ?? []).map((o) => o.slug),
      ...(inFile.get(nk) ?? []).filter((o) => o.index !== p.index).map((o) => o.slug),
    ].filter((slug) => slug !== p.slug)
    for (const slug of [...new Set(others)].slice(0, 3)) {
      p.warnings.push(`Possible duplicate of ${slug} (same name and edition)`)
    }

    for (const rel of relationsOf(byIndex.get(p.index)!.value)) {
      const k = key(rel.kind, rel.slug)
      if (!stored.has(k) && !fileSlugs.has(k)) p.warnings.push(`Reference not found: ${rel.kind}:${rel.slug}`)
    }
  }

  const counts: ImportPlan['counts'] = { new: 0, update: 0, unchanged: 0, invalid: 0, conflict: 0, warnings: 0 }
  const records = steps.map((s) => {
    counts[s.planned.status] += 1
    if (s.planned.warnings.length > 0) counts.warnings += 1
    return s.planned
  })
  return { records, counts }
}

export function partsOf<T>(items: T[], size: number = IMPORT_PART_SIZE): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

export function formatSummary(c: ImportPlan['counts']): string {
  return `${c.new} new, ${c.update} updates, ${c.unchanged} unchanged, ${c.invalid} invalid, ${c.conflict} conflicts, ${c.warnings} warnings`
}
