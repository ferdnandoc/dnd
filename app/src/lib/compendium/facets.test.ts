import { describe, expect, it } from 'vitest'
import { ENTRY_CATEGORIES, TYPED_KINDS } from './kinds'
import { COMMON_FACETS, FACETS, facetsToFilters, packsByRuleset } from './facets'

const ALL = [...TYPED_KINDS, ...ENTRY_CATEGORIES]

describe('FACETS definitions', () => {
  it('has an entry for every kind', () => {
    for (const k of ALL) expect(FACETS[k], k).toBeDefined()
  })
  it('has unique keys per kind, also against the common facets', () => {
    for (const k of ALL) {
      const keys = [...COMMON_FACETS, ...FACETS[k]].map((f) => f.key)
      expect(new Set(keys).size, k).toBe(keys.length)
    }
  })
  it('gives every enum facet at least one option (except the dynamic pack list)', () => {
    for (const k of ALL) {
      for (const f of FACETS[k]) if (f.kind === 'enum') expect(f.options.length, `${k}.${f.key}`).toBeGreaterThan(0)
    }
  })
  it('has no em-dash in labels', () => {
    expect(JSON.stringify([FACETS, COMMON_FACETS])).not.toContain('\u2014')
  })
})

describe('facetsToFilters on world categories', () => {
  it('trap by severity, minimum level and nature', () => {
    expect(facetsToFilters('trap', { subtype: 'deadly', level: [3, 20], nature: 'magical' })).toEqual([
      { op: 'eq', column: 'subtype', value: 'deadly' },
      { op: 'gte', column: 'level', value: 3 },
      { op: 'contains', column: 'data', value: { nature: 'magical' } },
    ])
  })
  it('hazard by interval is a scalar in data', () => {
    expect(facetsToFilters('hazard', { interval: 'hour' })).toEqual([
      { op: 'contains', column: 'data', value: { interval: 'hour' } },
    ])
  })
  it('bastion facilities by order (list) and space (scalar)', () => {
    expect(facetsToFilters('bastion-facility', { order: 'trade', space: 'vast' })).toEqual([
      { op: 'contains', column: 'data', value: { space: 'vast' } },
      { op: 'contains', column: 'data', value: { orders: ['trade'] } },
    ])
  })
  it('deity by rank', () => {
    expect(facetsToFilters('deity', { rank: 'greater' })).toEqual([
      { op: 'contains', column: 'data', value: { rank: 'greater' } },
    ])
  })
  it('combat-only actions filter data.combat_only', () => {
    expect(facetsToFilters('action', { combat_only: true })).toEqual([
      { op: 'contains', column: 'data', value: { combat_only: true } },
    ])
  })
})

describe('facetsToFilters', () => {
  it('level 3 and class Wizard on spells', () => {
    expect(facetsToFilters('spell', { level: '3', class: 'Wizard' })).toEqual([
      { op: 'eq', column: 'level', value: 3 },
      { op: 'contains', column: 'classes', value: ['Wizard'] },
    ])
  })
  it('cantrips (level 0) are a real filter', () => {
    expect(facetsToFilters('spell', { level: '0' })).toEqual([{ op: 'eq', column: 'level', value: 0 }])
  })
  it('CR range 1 to 5 on monsters', () => {
    expect(facetsToFilters('monster', { cr: [1, 5] })).toEqual([
      { op: 'gte', column: 'challenge_rating_decimal', value: 1 },
      { op: 'lte', column: 'challenge_rating_decimal', value: 5 },
    ])
  })
  it('a range that covers the whole scale gives no filter', () => {
    expect(facetsToFilters('monster', { cr: [0, 30] })).toEqual([])
  })
  it('class option for warlock filters data.class_slugs', () => {
    expect(facetsToFilters('class-option', { class: 'warlock' })).toEqual([
      { op: 'contains', column: 'data', value: { class_slugs: ['warlock'] } },
    ])
  })
  it('edition 2014 is a common facet', () => {
    expect(facetsToFilters('feat', { edition: '2014' })).toEqual([{ op: 'eq', column: 'edition', value: '2014' }])
  })
  it('pack filters pack_id', () => {
    expect(facetsToFilters('item', { pack: 'abc' })).toEqual([{ op: 'eq', column: 'pack_id', value: 'abc' }])
  })
  it('subclass by class uses parent_slug', () => {
    expect(facetsToFilters('subclass', { class: 'wizard' })).toEqual([{ op: 'eq', column: 'parent_slug', value: 'wizard' }])
  })
  it('bool facets filter only when true', () => {
    expect(facetsToFilters('spell', { ritual: true, concentration: false })).toEqual([
      { op: 'eq', column: 'ritual', value: true },
    ])
  })
  it('feat category uses subtype and minimum level a range on level', () => {
    expect(facetsToFilters('feat', { category: 'origin', level: [4, 20] })).toEqual([
      { op: 'eq', column: 'subtype', value: 'origin' },
      { op: 'gte', column: 'level', value: 4 },
    ])
  })
  it('empty values and unknown keys give no filter', () => {
    expect(facetsToFilters('spell', { level: '', school: '', nope: 'x' })).toEqual([])
  })
  it('item attunement and rarity', () => {
    expect(facetsToFilters('item', { rarity: 'rare', attunement: true })).toEqual([
      { op: 'eq', column: 'rarity', value: 'rare' },
      { op: 'eq', column: 'requires_attunement', value: true },
    ])
  })
  it('ignores a value of the wrong shape', () => {
    expect(facetsToFilters('monster', { cr: 'x' as never })).toEqual([])
    expect(facetsToFilters('spell', { ritual: 'yes' as never })).toEqual([])
  })
})

describe('ruleset facet', () => {
  const packs = [
    { id: 'a', license: 'cc-by-4.0', edition: '2024' },
    { id: 'b', license: 'personal-copy', edition: '2014' },
    { id: 'c', license: 'own', edition: '2024' },
    { id: 'd', license: 'personal-copy', edition: '2024' },
  ]
  it('groups pack ids by ruleset', () => {
    expect(packsByRuleset(packs)).toEqual({ srd: ['a'], '5e': ['b'], '5.5e': ['c', 'd'] })
  })
  it('filters by the packs of the chosen ruleset', () => {
    const ctx = { packsByRuleset: packsByRuleset(packs) }
    expect(facetsToFilters('monster', { ruleset: '5.5e' }, ctx)).toEqual([{ op: 'in', column: 'pack_id', value: ['c', 'd'] }])
  })
  it('matches nothing for a ruleset with no packs, and adds no filter without context', () => {
    expect(facetsToFilters('monster', { ruleset: 'srd' }, { packsByRuleset: {} })).toEqual([{ op: 'in', column: 'pack_id', value: [] }])
    expect(facetsToFilters('monster', { ruleset: 'srd' })).toEqual([])
  })
})
