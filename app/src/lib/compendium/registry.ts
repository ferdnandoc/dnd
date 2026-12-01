import type { z } from 'zod'
import type { CompendiumKind, Edition, EntryCategory } from './kinds'
import { itemSchema } from './schemas/item'
import { monsterSchema } from './schemas/monster'
import { spellSchema } from './schemas/spell'

export type FacetColumns = {
  subtype: string | null
  parent_slug: string | null
  level: number | null
  rarity: string | null
}

/** Schema of each kind. Category files add theirs with `registerKind`. */
export const SCHEMAS: Partial<Record<CompendiumKind, z.ZodTypeAny>> = {
  monster: monsterSchema,
  spell: spellSchema,
  item: itemSchema,
}

/** Facet columns of each generic category, derived from the record. */
export const FACETS_OF: Partial<Record<EntryCategory, (r: Record<string, unknown>) => FacetColumns>> = {}

export const COMMON_KEYS: readonly string[] = [
  'slug',
  'name',
  'name_pt',
  'edition',
  'source',
  'summary',
  'tags',
  'relations',
  'schema_version',
]

/** Used by the category files and by tests. Registering a kind twice replaces it. */
export function registerKind(
  kind: CompendiumKind,
  schema: z.ZodTypeAny,
  facets?: (r: Record<string, unknown>) => FacetColumns,
): void {
  SCHEMAS[kind] = schema
  if (facets) FACETS_OF[kind as EntryCategory] = facets
}

export type RowPack = { id: string; edition: Edition }

const NO_FACETS: FacetColumns = { subtype: null, parent_slug: null, level: null, rarity: null }

// Keys that never go into the generic `data` column.
const NOT_IN_DATA = new Set([...COMMON_KEYS, 'description', 'description_md', 'category', 'kind', 'data'])

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/**
 * Builds the database row of a validated record. Typed kinds keep their
 * columns; `kind` is dropped, and so is `category` except on items, where
 * `category` is a real column (weapon, armor, ...). Generic categories get the
 * common columns, the facet columns and the rest of the record in `data`.
 */
export function toRow(
  kind: CompendiumKind,
  record: Record<string, unknown>,
  pack: RowPack,
  userId: string,
  now: string,
): Record<string, unknown> {
  const edition = (record.edition as Edition | undefined) ?? pack.edition

  if (kind === 'monster' || kind === 'spell' || kind === 'item') {
    const { kind: _kind, category, ...rest } = record
    return {
      ...rest,
      ...(kind === 'item' && category !== undefined ? { category } : {}),
      pack_id: pack.id,
      edition,
      created_by: userId,
      updated_at: now,
      data: isPlainObject(record.data) ? record.data : {},
    }
  }

  const facets = FACETS_OF[kind]?.(record) ?? NO_FACETS
  const data: Record<string, unknown> = isPlainObject(record.data) ? { ...record.data } : {}
  for (const [k, v] of Object.entries(record)) {
    if (!NOT_IN_DATA.has(k)) data[k] = v
  }

  const row: Record<string, unknown> = {
    category: kind,
    slug: record.slug,
    name: record.name,
    name_pt: record.name_pt ?? null,
    summary: record.summary ?? '',
    tags: record.tags ?? [],
    relations: record.relations ?? [],
    description_md: record.description_md ?? record.description ?? '',
    pack_id: pack.id,
    edition,
    created_by: userId,
    updated_at: now,
    schema_version: record.schema_version ?? 1,
    subtype: facets.subtype,
    parent_slug: facets.parent_slug,
    level: facets.level,
    rarity: facets.rarity,
    data,
  }
  if (record.source !== undefined) row.source = record.source
  return row
}

/** Validates the `data` of a stored entry. Corrupted data gives `null` instead of an error. */
export function parseEntryData<T = unknown>(category: EntryCategory, data: unknown): T | null {
  const schema = SCHEMAS[category]
  if (!schema || !isPlainObject(data)) return null
  return schema.safeParse({ name: 'x', ...data }).success ? (data as T) : null
}
