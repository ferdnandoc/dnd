import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FACETS_OF, SCHEMAS } from '../registry'
import { facetsGift, giftSchema } from './gift'

const templates = (): Record<string, any>[] =>
  JSON.parse(readFileSync(join(__dirname, '../../../../../docs/compendium-templates/gift.json'), 'utf8'))

const ok = (v: unknown) => giftSchema.safeParse(v).success
const benefit = { key: 'steady', name: 'Steady', desc: 'x' }
const minimal = () => ({ name: 'Blessing', gift_kind: 'blessing', benefits: [benefit] })

describe('giftSchema', () => {
  it('accepts a minimal gift and the template', () => {
    expect(ok(minimal())).toBe(true)
    for (const t of templates()) expect(giftSchema.safeParse(t).success, t.slug).toBe(true)
  })
  it('registers itself with subtype = gift_kind and the optional rarity', () => {
    expect(SCHEMAS.gift).toBe(giftSchema)
    expect(FACETS_OF.gift).toBe(facetsGift)
    expect(facetsGift(minimal())).toEqual({ subtype: 'blessing', parent_slug: null, level: null, rarity: null })
    expect(facetsGift({ ...minimal(), rarity: 'rare' }).rarity).toBe('rare')
  })
  it('rejects a gift_kind outside the list', () => {
    expect(ok({ ...minimal(), gift_kind: 'tithe' })).toBe(false)
    for (const k of ['blessing', 'charm', 'mark-of-prestige', 'training', 'piety', 'epic-boon-2014', 'other']) {
      expect(ok({ ...minimal(), gift_kind: k }), k).toBe(true)
    }
  })
  it('validates uses and rarity', () => {
    expect(ok({ ...minimal(), uses: { count: 1, then: 'vanishes' } })).toBe(true)
    expect(ok({ ...minimal(), uses: { count: 1, then: 'explodes' } })).toBe(false)
    expect(ok({ ...minimal(), rarity: 'mythic' })).toBe(false)
  })
  it('requires at least one benefit', () => {
    expect(ok({ name: 'X', gift_kind: 'charm', benefits: [] })).toBe(false)
  })
})
