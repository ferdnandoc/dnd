import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FACETS_OF, SCHEMAS } from '../registry'
import { diceRange, facetsTable, tableSchema } from './table'

const templates = (): Record<string, any>[] =>
  JSON.parse(readFileSync(join(__dirname, '../../../../../docs/compendium-templates/table.json'), 'utf8'))

const ok = (v: unknown) => tableSchema.safeParse(v).success
const rows = (...r: [number, number][]) => r.map(([min, max], i) => ({ min, max, text: `row ${i}` }))
const random = (dice: string, entries: unknown) => ({ name: 'T', table_kind: 'random', dice, entries })

describe('diceRange', () => {
  it('1dN gives 1 to N', () => {
    expect(diceRange('1d6')).toEqual({ min: 1, max: 6 })
    expect(diceRange('1d4')).toEqual({ min: 1, max: 4 })
    expect(diceRange('1d100')).toEqual({ min: 1, max: 100 })
  })
  it('2d6 gives 2 to 12', () => {
    expect(diceRange('2d6')).toEqual({ min: 2, max: 12 })
  })
  it('any other format is invalid', () => {
    for (const d of ['3d6', '2d8', 'd6', '1d1', '1d101', '1d0', '1d6+1', '', 'abc', '1D6', '01d6']) {
      expect(diceRange(d), d).toBeNull()
    }
  })
})

describe('tableSchema', () => {
  it('accepts every record of the template', () => {
    for (const t of templates()) expect(tableSchema.safeParse(t).success, t.slug).toBe(true)
  })
  it('registers itself with subtype = table_kind', () => {
    expect(SCHEMAS.table).toBe(tableSchema)
    expect(FACETS_OF.table).toBe(facetsTable)
    expect(facetsTable({ table_kind: 'reference' })).toEqual({ subtype: 'reference', parent_slug: null, level: null, rarity: null })
  })
  it('accepts ranges that cover the die', () => {
    expect(ok(random('1d6', rows([1, 3], [4, 5], [6, 6])))).toBe(true)
    expect(ok(random('2d6', rows([2, 6], [7, 12])))).toBe(true)
    expect(ok(random('1d100', rows([1, 50], [51, 100])))).toBe(true)
  })
  it('accepts rows out of order', () => {
    expect(ok(random('1d6', rows([4, 6], [1, 3])))).toBe(true)
  })
  it('rejects a 1d6 table with ranges 1-3 and 5-6', () => {
    expect(ok(random('1d6', rows([1, 3], [5, 6])))).toBe(false)
  })
  it('rejects overlaps, short coverage and values beyond the die', () => {
    expect(ok(random('1d6', rows([1, 3], [3, 6])))).toBe(false)
    expect(ok(random('1d6', rows([1, 3], [4, 5])))).toBe(false)
    expect(ok(random('1d6', rows([2, 6])))).toBe(false)
    expect(ok(random('1d6', rows([1, 3], [4, 7])))).toBe(false)
    expect(ok(random('1d6', rows([4, 3], [1, 3])))).toBe(false)
  })
  it('requires a valid die and min/max on every row of a random table', () => {
    expect(ok(random('3d6', rows([3, 18])))).toBe(false)
    expect(ok({ name: 'T', table_kind: 'random', entries: rows([1, 6]) })).toBe(false)
    expect(ok(random('1d6', [{ text: 'x' }]))).toBe(false)
  })
  it('a reference table has no dice and rows without min or max', () => {
    expect(ok({ name: 'T', table_kind: 'reference', entries: [{ text: 'Wood' }] })).toBe(true)
    expect(ok({ name: 'T', table_kind: 'reference', dice: '1d6', entries: [{ text: 'Wood' }] })).toBe(false)
    expect(ok({ name: 'T', table_kind: 'reference', entries: [{ min: 1, max: 2, text: 'Wood' }] })).toBe(false)
  })
  it('cells must match the columns', () => {
    const base = { name: 'T', table_kind: 'reference', columns: ['Material', 'AC'] }
    expect(ok({ ...base, entries: [{ text: 'Wood', cells: ['Wood', '15'] }] })).toBe(true)
    expect(ok({ ...base, entries: [{ text: 'Wood', cells: ['Wood'] }] })).toBe(false)
  })
  it('validates the ref of a row', () => {
    const e = (ref: unknown) => random('1d6', [{ min: 1, max: 6, text: 'x', ref }])
    expect(ok(e({ kind: 'monster', slug: 'goblin-warrior' }))).toBe(true)
    expect(ok(e({ kind: 'dragon', slug: 'goblin-warrior' }))).toBe(false)
    expect(ok(e({ kind: 'monster', slug: 'Bad Slug' }))).toBe(false)
  })
  it('requires table_kind and entries', () => {
    expect(ok({ name: 'T', entries: [{ text: 'x' }] })).toBe(false)
    expect(ok({ name: 'T', table_kind: 'reference', entries: [] })).toBe(false)
    expect(ok({ name: 'T', table_kind: 'lottery', entries: [{ text: 'x' }] })).toBe(false)
  })
})
