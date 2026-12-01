import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import {
  IMPORT_MAX_BYTES,
  IMPORT_MAX_RECORDS,
  extractRecords,
  formatSummary,
  partsOf,
  planImport,
  slugsToLookup,
  type ExistingRow,
  type PackInfo,
} from './importPlan'
import { HOMEBREW_PACK_ID, SRD_PACK_ID } from './kinds'
import { SCHEMAS, registerKind, toRow } from './registry'
import { entryCommonShape } from './schemas/base'

registerKind('feat', z.object({ ...entryCommonShape, description: z.string().optional() }).strict())

const srd: PackInfo = { id: SRD_PACK_ID, slug: 'srd-5-2-1', slug_prefix: '', edition: '2024' }
const homebrew: PackInfo = { id: HOMEBREW_PACK_ID, slug: 'homebrew', slug_prefix: 'homebrew_', edition: '2024' }
const NOW = '2026-12-01T00:00:00Z'

function ex(text: string, kind: Parameters<typeof extractRecords>[2] = null) {
  return extractRecords(text, text.length, kind)
}
function spell(extra: Record<string, unknown> = {}) {
  return { name: 'Fireball', level: 3, school: 'Evocation', ...extra }
}
function existingOf(rec: Record<string, unknown>, pack: PackInfo, slug: string, kind: 'spell' = 'spell'): ExistingRow {
  const row = toRow(kind, { ...rec, slug }, { id: pack.id, edition: pack.edition }, 'u', NOW)
  return {
    kind,
    slug,
    pack_id: pack.id,
    name: String(rec.name),
    edition: String(row.edition),
    row: { ...row, id: 'x', created_at: 'c', search: "'f'" },
  }
}
function plan(records: Record<string, unknown>[], opts: { pack?: PackInfo; existing?: ExistingRow[]; allowMove?: boolean } = {}) {
  const { records: recs } = ex(JSON.stringify(records), 'spell')
  return planImport({
    records: recs,
    pack: opts.pack ?? srd,
    existing: opts.existing ?? [],
    allowMove: opts.allowMove ?? false,
    userId: 'u',
    now: NOW,
  })
}

describe('planImport edition rules', () => {
  const bg2014 = { name: 'Hermit', skill_proficiencies: ['medicine'], feature: { name: 'Discovery', desc: 'x' } }
  const run = (pack: PackInfo, record: Record<string, unknown>) =>
    planImport({
      records: ex(JSON.stringify([record]), 'background').records,
      pack,
      existing: [],
      allowMove: false,
      userId: 'u',
      now: NOW,
    })

  it('applies the 2014 rules to a record without edition in a 2014 pack', () => {
    const old: PackInfo = { id: HOMEBREW_PACK_ID, slug: 'old', slug_prefix: 'old_', edition: '2014' }
    expect(run(old, bg2014).records[0].status).toBe('new')
    expect(run(homebrew, bg2014).records[0].status).toBe('invalid')
  })
})

describe('extractRecords', () => {
  it('refuses a file over 10 MB', () => {
    const r = extractRecords('[]', IMPORT_MAX_BYTES + 1, null)
    expect(r.fatal).toBe('File too large. Split it into files of up to 10 MB.')
  })
  it('reports invalid JSON', () => {
    expect(ex('{x').fatal).toMatch(/^Invalid JSON: /)
  })
  it('reads a keyed object and takes the kind from the key', () => {
    const r = ex(JSON.stringify({ spells: [spell()] }))
    expect(r.fatal).toBeNull()
    expect(r.records).toHaveLength(1)
    expect(r.records[0].kind).toBe('spell')
  })
  it('reads several keys and entries with mixed categories', () => {
    const r = ex(
      JSON.stringify({
        pack: 'x',
        entries: [{ name: 'A', category: 'feat' }, { name: 'B', kind: 'spell' }, { name: 'C' }],
      }),
      'item',
    )
    expect(r.records.map((x) => x.kind)).toEqual(['feat', 'spell', 'item'])
  })
  it('uses the default kind for a bare array and numbers records from 1', () => {
    const r = ex(JSON.stringify([spell(), spell({ name: 'Hex' })]), 'spell')
    expect(r.records.map((x) => [x.index, x.kind])).toEqual([
      [1, 'spell'],
      [2, 'spell'],
    ])
  })
  it('keeps an item category that is not a kind as a column', () => {
    const r = ex(JSON.stringify({ items: [{ name: 'Sword', category: 'weapon' }] }))
    expect(r.records[0].kind).toBe('item')
  })
  it('rejects other shapes', () => {
    expect(ex('42').fatal).toBe('Expected a JSON array or an object with "entries".')
    expect(ex('{"foo": 1}').fatal).toBe('Expected a JSON array or an object with "entries".')
  })
  it('refuses more than 5000 records', () => {
    const big = JSON.stringify(Array.from({ length: IMPORT_MAX_RECORDS + 1 }, () => ({ name: 'x' })))
    expect(ex(big, 'spell').fatal).toBe('Too many records. Split it into files of up to 5000 records.')
  })
  it('turns a non-object item into a record that fails planning', () => {
    const r = ex('[1, null]', 'spell')
    expect(r.records).toHaveLength(2)
    const p = planImport({ records: r.records, pack: srd, existing: [], allowMove: false, userId: 'u', now: NOW })
    expect(p.records.map((x) => x.errors)).toEqual([['Not an object'], ['Not an object']])
  })
})

describe('planImport', () => {
  it('marks a record without kind as invalid', () => {
    const { records } = ex(JSON.stringify([{ name: 'X' }]))
    const p = planImport({ records, pack: srd, existing: [], allowMove: false, userId: 'u', now: NOW })
    expect(p.records[0].status).toBe('invalid')
    expect(p.records[0].errors).toEqual(['Unknown category'])
  })
  it('marks a category without schema as not supported yet', () => {
    // Every category has a schema by now: take one away for the test.
    const saved = SCHEMAS.psionic
    delete SCHEMAS.psionic
    try {
      const { records } = ex(JSON.stringify([{ name: 'X', category: 'psionic' }]))
      const p = planImport({ records, pack: srd, existing: [], allowMove: false, userId: 'u', now: NOW })
      expect(p.records[0].errors).toEqual(['Category not supported yet'])
    } finally {
      SCHEMAS.psionic = saved
    }
  })
  it('requires a name', () => {
    const p = plan([{ level: 1 }, { name: '   ' }])
    expect(p.records.map((r) => r.errors)).toEqual([['Missing "name"'], ['Missing "name"']])
  })
  it('reports schema errors with the field', () => {
    const p = plan([spell({ level: 12 })])
    expect(p.records[0].status).toBe('invalid')
    expect(p.records[0].errors.join(' ')).toMatch(/level:/)
  })
  it('marks both records of a duplicated slug', () => {
    const p = plan([spell(), spell()])
    expect(p.records.map((r) => r.status)).toEqual(['invalid', 'invalid'])
    expect(p.records[0].errors[0]).toBe('Duplicate slug in file (records #1 and #2)')
    expect(p.records[1].errors[0]).toBe('Duplicate slug in file (records #1 and #2)')
  })
  it('builds the slug from the name and the pack prefix', () => {
    const p = plan([spell({ name: 'Hex' })], { pack: homebrew })
    expect(p.records[0].slug).toBe('homebrew_hex')
    expect(p.records[0].status).toBe('new')
    expect(p.records[0].row?.pack_id).toBe(HOMEBREW_PACK_ID)
  })
  it('refuses a slug without the pack prefix', () => {
    const pack: PackInfo = { ...srd, slug_prefix: 'phb24_' }
    const p = plan([spell({ name: 'Hex', slug: 'hex' })], { pack })
    expect(p.records[0].status).toBe('invalid')
    expect(p.records[0].errors).toContain('Slug must start with phb24_')
  })
  it('detects unchanged and update in the same pack', () => {
    const same = existingOf(spell(), srd, 'fireball')
    expect(plan([spell()], { existing: [same] }).records[0].status).toBe('unchanged')
    expect(plan([spell({ level: 2 })], { existing: [same] }).records[0].status).toBe('update')
  })
  it('is unchanged when the database holds defaults the record omits', () => {
    const e = existingOf(spell(), srd, 'fireball')
    e.row = { ...e.row, summary: '', tags: [], relations: [], name_pt: null, source: 'SRD' }
    expect(plan([spell()], { existing: [e] }).records[0].status).toBe('unchanged')
  })
  it('treats null and absent as equal and ignores key order in objects', () => {
    const e = existingOf(spell({ data: { a: 1, b: 2 } }), srd, 'fireball')
    e.row = { ...e.row, material_note: null }
    const p = plan([spell({ material_note: null, data: { b: 2, a: 1 } })], { existing: [e] })
    expect(p.records[0].status).toBe('unchanged')
  })
  it('reports a conflict for a slug in another pack, and moves with allowMove', () => {
    const other = existingOf(spell(), homebrew, 'fireball')
    const c = plan([spell()], { existing: [other] }).records[0]
    expect(c.status).toBe('conflict')
    expect(c.movesFromPack).toBe(HOMEBREW_PACK_ID)
    const m = plan([spell()], { existing: [other], allowMove: true }).records[0]
    expect(m.status).toBe('update')
    expect(m.movesFromPack).toBe(HOMEBREW_PACK_ID)
  })
  it('warns about a possible duplicate in the database', () => {
    const e = existingOf(spell({ name: 'Goblin Warrior' }), srd, 'goblin-warrior')
    const p = plan([spell({ name: 'Goblin Warrior' })], { pack: homebrew, existing: [e] })
    expect(p.records[0].status).toBe('new')
    expect(p.records[0].slug).toBe('homebrew_goblin-warrior')
    expect(p.records[0].warnings).toContain('Possible duplicate of goblin-warrior (same name and edition)')
    expect(p.counts.warnings).toBe(1)
  })
  it('warns about a possible duplicate inside the file, ignoring accents and case', () => {
    const p = plan([spell({ name: 'Café', slug: 'cafe-a' }), spell({ name: 'cafe', slug: 'cafe-b' })])
    expect(p.records[0].warnings[0]).toMatch(/Possible duplicate of cafe-b/)
    expect(p.records[1].warnings[0]).toMatch(/Possible duplicate of cafe-a/)
  })
  it('does not warn when the edition differs', () => {
    const e = existingOf(spell({ name: 'Hex', edition: '2014' }), srd, 'hex-2014')
    const p = plan([spell({ name: 'Hex' })], { existing: [e] })
    expect(p.records[0].warnings).toEqual([])
  })
  it('warns about a relation to a slug that does not exist', () => {
    const rel = (slug: string) => ({ type: 'see-also', kind: 'spell', slug })
    const e = existingOf(spell({ name: 'Hex' }), srd, 'hex')
    const p = plan([spell({ relations: [rel('hex'), rel('missing-spell'), rel('fireball')] })], { existing: [e] })
    expect(p.records[0].warnings).toEqual(['Reference not found: spell:missing-spell'])
  })
  it('validates a registered generic category', () => {
    const { records } = ex(JSON.stringify([{ name: 'Alert', category: 'feat', description: 'x' }]))
    const p = planImport({ records, pack: srd, existing: [], allowMove: false, userId: 'u', now: NOW })
    expect(p.records[0].status).toBe('new')
    expect(p.records[0].row?.category).toBe('feat')
  })
  it('counts every status', () => {
    const e = existingOf(spell(), srd, 'fireball')
    const p = plan([spell(), spell({ name: 'Hex' }), { level: 1 }], { existing: [e] })
    expect(p.counts).toMatchObject({ new: 1, unchanged: 1, invalid: 1, update: 0, conflict: 0 })
  })
  it('plans 5000 spells in under 2000 ms', () => {
    const recs = Array.from({ length: 5000 }, (_, i) => spell({ name: `Spell ${i}` }))
    const t0 = performance.now()
    const p = plan(recs)
    const ms = performance.now() - t0
    expect(p.counts.new).toBe(5000)
    expect(ms).toBeLessThan(2000)
  })
})

describe('slugsToLookup', () => {
  it('lists slugs per kind, including relation targets', () => {
    const { records } = ex(
      JSON.stringify([
        spell({ name: 'Hex' }),
        spell({ name: 'Bane', relations: [{ type: 'see-also', kind: 'feat', slug: 'alert' }] }),
        { level: 1 },
      ]),
      'spell',
    )
    const m = slugsToLookup(records, homebrew)
    expect(m.get('spell')?.sort()).toEqual(['homebrew_bane', 'homebrew_hex'].sort())
    expect(m.get('feat')).toEqual(['alert'])
  })
})

describe('formatSummary and partsOf', () => {
  it('formats the counts with the exact text', () => {
    expect(
      formatSummary({ new: 2, update: 1, unchanged: 0, invalid: 3, conflict: 1, warnings: 1 }),
    ).toBe('2 new, 1 updates, 0 unchanged, 3 invalid, 1 conflicts, 1 warnings')
  })
  it('splits 450 items in parts of 200, 200 and 50', () => {
    expect(partsOf(Array.from({ length: 450 }, (_, i) => i)).map((p) => p.length)).toEqual([200, 200, 50])
    expect(partsOf([])).toEqual([])
  })
})
