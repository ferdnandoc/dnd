import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FACETS_OF, SCHEMAS } from '../registry'
import { deckSchema, facetsDeck } from './deck'

const templates = (): Record<string, any>[] =>
  JSON.parse(readFileSync(join(__dirname, '../../../../../docs/compendium-templates/deck.json'), 'utf8'))

const ok = (v: unknown) => deckSchema.safeParse(v).success
const card = (key: string, extra: Record<string, unknown> = {}) => ({ key, name: key.toUpperCase(), effect_md: 'x', ...extra })
const minimal = (): Record<string, any> => ({ name: 'Deck', cards: [card('a'), card('b'), card('c')] })

describe('deckSchema', () => {
  it('accepts a minimal deck and the template (6 cards)', () => {
    expect(ok(minimal())).toBe(true)
    const [t] = templates()
    expect(t.cards).toHaveLength(6)
    for (const d of templates()) expect(deckSchema.safeParse(d).success, d.slug).toBe(true)
  })
  it('registers itself with rarity as the facet', () => {
    expect(SCHEMAS.deck).toBe(deckSchema)
    expect(FACETS_OF.deck).toBe(facetsDeck)
    expect(facetsDeck({ ...minimal(), rarity: 'rare' })).toEqual({ subtype: null, parent_slug: null, level: null, rarity: 'rare' })
    expect(facetsDeck(minimal()).rarity).toBeNull()
  })
  it('rejects a repeated card key', () => {
    expect(ok({ ...minimal(), cards: [card('a'), card('a')] })).toBe(false)
  })
  it('requires at least one card with an effect', () => {
    expect(ok({ name: 'D', cards: [] })).toBe(false)
    expect(ok({ name: 'D', cards: [{ key: 'a', name: 'A' }] })).toBe(false)
  })
  it('variants must name existing card keys, and be unique', () => {
    expect(ok({ ...minimal(), variants: [{ key: 'short', name: 'Short', card_keys: ['a', 'b'] }] })).toBe(true)
    expect(ok({ ...minimal(), variants: [{ key: 'short', name: 'Short', card_keys: ['a', 'z'] }] })).toBe(false)
    expect(
      ok({
        ...minimal(),
        variants: [
          { key: 'v', name: 'V', card_keys: ['a'] },
          { key: 'v', name: 'W', card_keys: ['b'] },
        ],
      }),
    ).toBe(false)
  })
  it('draw_die must cover the number of cards (count included)', () => {
    expect(ok({ ...minimal(), draw_die: '1d4' })).toBe(true)
    expect(ok({ ...minimal(), draw_die: '1d3' })).toBe(true)
    expect(ok({ ...minimal(), draw_die: '1d2' })).toBe(false)
    expect(ok({ ...minimal(), cards: [card('a', { count: 3 }), card('b')], draw_die: '1d3' })).toBe(false)
    expect(ok({ ...minimal(), cards: [card('a', { count: 3 }), card('b')], draw_die: '1d4' })).toBe(true)
    expect(ok({ ...minimal(), draw_die: '3d6' })).toBe(false)
  })
  it('validates rarity and item_slug', () => {
    expect(ok({ ...minimal(), rarity: 'legendary', item_slug: 'homebrew_deck-item' })).toBe(true)
    expect(ok({ ...minimal(), rarity: 'mythic' })).toBe(false)
    expect(ok({ ...minimal(), item_slug: 'Bad Slug' })).toBe(false)
  })
})
