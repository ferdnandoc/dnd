import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

type SeedItem = {
  slug: string
  name: string
  category: string
  weapon_detail: unknown
  armor_detail: unknown
}

const items: SeedItem[] = JSON.parse(
  readFileSync(join(__dirname, '../../supabase/seed-data/items.json'), 'utf8'),
)

// Thrown consumables filed as weapons in the SRD data; they have no weapon
// stat block and are not duplicates, so they stay as they are.
const WEAPONS_WITHOUT_DETAIL = ['alchemists-fire', 'holy-water', 'oil']

describe('compendium items seed', () => {
  it('has no repeated item names', () => {
    const names = items.map((i) => i.name.toLowerCase())
    expect(new Set(names).size).toBe(names.length)
  })

  it('keeps 333 items', () => {
    expect(items.length).toBe(333)
  })

  it('has no plain shield', () => {
    expect(items.find((i) => i.slug === 'shield')).toBeUndefined()
  })

  it('shield is a shield', () => {
    expect(items.find((i) => i.slug === 'srd_shield')?.category).toBe('shield')
  })

  it('every weapon has weapon_detail', () => {
    for (const i of items.filter(
      (x) => x.category === 'weapon' && !WEAPONS_WITHOUT_DETAIL.includes(x.slug),
    )) {
      expect(i.weapon_detail, i.slug).not.toBeNull()
    }
  })

  it('every armor has armor_detail', () => {
    for (const i of items.filter((x) => x.category === 'armor')) {
      expect(i.armor_detail, i.slug).not.toBeNull()
    }
  })

  it('every slug is unique', () => {
    const slugs = items.map((i) => i.slug)
    expect(new Set(slugs).size).toBe(slugs.length)
  })
})
