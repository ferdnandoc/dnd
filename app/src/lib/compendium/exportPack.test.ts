import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { buildExportFile, rowsToExport, PRIVATE_NOTICE } from './exportPack'
import { planImport, extractRecords, type ExistingRow, type PackInfo } from './importPlan'
import { HOMEBREW_PACK_ID } from './kinds'
import { registerKind, toRow } from './registry'
import { entryCommonShape } from './schemas/base'

registerKind(
  'feat',
  z.object({ ...entryCommonShape, level: z.number().int().optional(), description: z.string().optional(), category_note: z.string().optional() }).strict(),
  (r) => ({ subtype: null, parent_slug: null, level: (r.level as number | undefined) ?? null, rarity: null }),
)

const pack: PackInfo = { id: HOMEBREW_PACK_ID, slug: 'homebrew', slug_prefix: 'homebrew_', edition: '2024' }
const NOW = '2026-12-01T00:00:00Z'

/** A stored row as the database returns it: the built row plus the columns it fills itself. */
function stored(kind: 'spell' | 'feat', record: Record<string, unknown>): ExistingRow & { raw: Record<string, unknown> } {
  const row = toRow(kind, record, { id: pack.id, edition: pack.edition }, 'u1', NOW)
  const raw = { ...row, id: 'id-1', created_at: NOW, search: "'x'", ...(kind === 'spell' ? { summary: '', tags: [], relations: [], schema_version: 1 } : {}) }
  return { kind, slug: String(record.slug), pack_id: pack.id, name: String(record.name), edition: String(row.edition), row: raw, raw }
}

function roundTrip(kind: 'spell' | 'feat', record: Record<string, unknown>) {
  const existing = stored(kind, record)
  const exported = rowsToExport(kind, [existing.raw])
  const { records, fatal } = extractRecords(JSON.stringify(exported), 100, kind)
  expect(fatal).toBeNull()
  return { exported, plan: planImport({ records, pack, existing: [existing], allowMove: false, userId: 'u2', now: NOW }) }
}

describe('rowsToExport', () => {
  it('round-trips a spell as unchanged', () => {
    const { plan, exported } = roundTrip('spell', {
      slug: 'homebrew_ember-lantern',
      name: 'Ember Lantern',
      level: 2,
      school: 'Evocation',
      concentration: true,
      classes: ['wizard'],
      description: 'A small light.',
    })
    expect(plan.records[0].errors).toEqual([])
    expect(plan.records[0].status).toBe('unchanged')
    expect(exported[0]).toMatchObject({ kind: 'spell' })
    expect(exported[0]).not.toHaveProperty('id')
    expect(exported[0]).not.toHaveProperty('pack_id')
    expect(exported[0]).not.toHaveProperty('created_by')
    expect(exported[0]).not.toHaveProperty('search')
    expect(exported[0]).not.toHaveProperty('updated_at')
  })
  it('round-trips a generic feat as unchanged and flattens data', () => {
    const { plan, exported } = roundTrip('feat', {
      slug: 'homebrew_steady-hand',
      name: 'Steady Hand',
      level: 4,
      description: 'You are calm.',
      category_note: 'x',
      tags: ['skill'],
    })
    expect(plan.records[0].errors).toEqual([])
    expect(plan.records[0].status).toBe('unchanged')
    expect(exported[0]).toMatchObject({ category: 'feat', slug: 'homebrew_steady-hand', description: 'You are calm.', level: 4, category_note: 'x' })
    expect(exported[0]).not.toHaveProperty('description_md')
    expect(exported[0]).not.toHaveProperty('data')
    expect(exported[0]).not.toHaveProperty('subtype')
    expect(exported[0]).not.toHaveProperty('rarity')
  })
  it('a changed field after export is an update', () => {
    const existing = stored('spell', { slug: 'homebrew_a', name: 'A', level: 1 })
    const [rec] = rowsToExport('spell', [existing.raw])
    const { records } = extractRecords(JSON.stringify([{ ...rec, level: 2 }]), 10, 'spell')
    const plan = planImport({ records, pack, existing: [existing], allowMove: false, userId: 'u', now: NOW })
    expect(plan.records[0].status).toBe('update')
  })
})

describe('export of a typed kind is self-describing', () => {
  it('an item keeps its own category and still imports as an item', () => {
    const [rec] = rowsToExport('item', [{ slug: 'homebrew_sword', name: 'Sword', category: 'weapon', id: 'x' }])
    expect(rec).toMatchObject({ kind: 'item', category: 'weapon' })
    const { records } = extractRecords(JSON.stringify({ entries: [rec] }), 100, null)
    expect(records[0].kind).toBe('item')
  })
})

describe('buildExportFile', () => {
  it('names the file and wraps the entries', () => {
    const f = buildExportFile({ slug: 'phb-2024', license: 'personal-copy' }, 'spell', [{ slug: 'phb24_a', name: 'A' }])
    expect(f.filename).toBe('phb-2024-spell.json')
    expect(JSON.parse(f.json)).toEqual({
      pack: 'phb-2024',
      notice: PRIVATE_NOTICE,
      entries: [{ slug: 'phb24_a', name: 'A' }],
    })
  })
  it('adds the notice only for personal-copy and other packs', () => {
    expect(JSON.parse(buildExportFile({ slug: 'h', license: 'own' }, 'spell', []).json)).not.toHaveProperty('notice')
    expect(JSON.parse(buildExportFile({ slug: 'h', license: 'other' }, 'spell', []).json).notice).toBe(PRIVATE_NOTICE)
  })
  it('the notice text is exact', () => {
    expect(PRIVATE_NOTICE).toBe('Private content. Do not commit this file.')
  })
})
