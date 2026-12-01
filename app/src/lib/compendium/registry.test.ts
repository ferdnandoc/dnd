import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { HOMEBREW_PACK_ID, SRD_PACK_ID } from './kinds'
import { COMMON_KEYS, FACETS_OF, SCHEMAS, parseEntryData, registerKind, toRow, type RowPack } from './registry'

const srdPack: RowPack = { id: SRD_PACK_ID, edition: '2024' }

describe('SCHEMAS', () => {
  it('starts with the three typed kinds', () => {
    expect(Object.keys(SCHEMAS)).toEqual(expect.arrayContaining(['monster', 'spell', 'item']))
  })
  it('COMMON_KEYS lists the shared fields', () => {
    expect([...COMMON_KEYS]).toEqual([
      'slug',
      'name',
      'name_pt',
      'edition',
      'source',
      'summary',
      'tags',
      'relations',
      'schema_version',
    ])
  })
})

describe('toRow for typed kinds', () => {
  it('drops kind, sets pack, edition, author and time', () => {
    const row = toRow('spell', { name: 'Fireball', slug: 'fireball', level: 3, kind: 'spell' }, srdPack, 'u1', 't')
    expect(row).toEqual({
      name: 'Fireball',
      slug: 'fireball',
      level: 3,
      pack_id: SRD_PACK_ID,
      edition: '2024',
      created_by: 'u1',
      updated_at: 't',
      data: {},
    })
  })
  it('keeps the record edition and data', () => {
    const row = toRow(
      'item',
      { name: 'X', slug: 'x', edition: '2014', category: 'weapon', data: { a: 1 } },
      { id: HOMEBREW_PACK_ID, edition: '2024' },
      'u1',
      't',
    )
    expect(row.edition).toBe('2014')
    expect(row.pack_id).toBe(HOMEBREW_PACK_ID)
    expect(row.data).toEqual({ a: 1 })
    // `category` is a real column on items and must stay
    expect(row.category).toBe('weapon')
  })
})

describe('toRow for generic categories', () => {
  registerKind(
    'feat',
    z.object({ name: z.string() }).passthrough(),
    (r) => ({
      subtype: typeof r.feat_category === 'string' ? r.feat_category : null,
      parent_slug: null,
      level: null,
      rarity: null,
    }),
  )

  it('builds the generic row', () => {
    const row = toRow(
      'feat',
      {
        name: 'Alert',
        slug: 'alert',
        feat_category: 'origin',
        benefits: [{ name: 'b' }],
        description: 'd',
        tags: ['x'],
      },
      srdPack,
      'u1',
      't',
    )
    expect(row.category).toBe('feat')
    expect(row.slug).toBe('alert')
    expect(row.name).toBe('Alert')
    expect(row.description_md).toBe('d')
    expect(row.tags).toEqual(['x'])
    expect(row.pack_id).toBe(SRD_PACK_ID)
    expect(row.edition).toBe('2024')
    expect(row.created_by).toBe('u1')
    expect(row.updated_at).toBe('t')
    expect(row.schema_version).toBe(1)
    expect(row.subtype).toBe('origin')
    expect(row.parent_slug).toBeNull()
    expect(row.level).toBeNull()
    expect(row.rarity).toBeNull()
    expect(row.data).toEqual({ feat_category: 'origin', benefits: [{ name: 'b' }] })
  })

  it('prefers description_md over description', () => {
    const row = toRow('feat', { name: 'A', slug: 'a', description_md: 'md', description: 'd' }, srdPack, 'u', 't')
    expect(row.description_md).toBe('md')
  })

  it('lets record fields win over record.data', () => {
    const row = toRow(
      'feat',
      { name: 'A', slug: 'a', feat_category: 'origin', data: { extra: { a: 1 }, feat_category: 'general' } },
      srdPack,
      'u',
      't',
    )
    expect((row.data as Record<string, unknown>).feat_category).toBe('origin')
    expect(((row.data as Record<string, any>).extra as Record<string, number>).a).toBe(1)
  })

  it('uses null facets when the category has no facet function', () => {
    const row = toRow('trap', { name: 'T', slug: 't' }, srdPack, 'u', 't')
    expect(row.category).toBe('trap')
    expect(row.subtype).toBeNull()
    expect(row.parent_slug).toBeNull()
    expect(row.level).toBeNull()
    expect(row.rarity).toBeNull()
    expect(FACETS_OF.trap).toBeUndefined()
  })

  it('defaults optional lists', () => {
    const row = toRow('trap', { name: 'T', slug: 't' }, srdPack, 'u', 't')
    expect(row.tags).toEqual([])
    expect(row.relations).toEqual([])
    expect(row.summary).toBe('')
  })
})

describe('parseEntryData', () => {
  it('returns null for corrupted data', () => {
    expect(parseEntryData('feat', 42)).toBeNull()
    expect(parseEntryData('feat', null)).toBeNull()
    expect(parseEntryData('feat', [1])).toBeNull()
  })
  it('returns the data when the schema accepts it', () => {
    const d = { feat_category: 'origin' }
    expect(parseEntryData('feat', d)).toEqual(d)
  })
  it('returns null for a category without a schema', () => {
    expect(parseEntryData('psionic', {})).toBeNull()
  })
  it('returns null when the schema rejects the data', () => {
    registerKind('hazard', z.object({ name: z.string(), severity: z.number() }).strict())
    expect(parseEntryData('hazard', { severity: 'high' })).toBeNull()
    expect(parseEntryData('hazard', { severity: 2 })).toEqual({ severity: 2 })
  })
})
