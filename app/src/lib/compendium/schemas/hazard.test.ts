import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FACETS_OF, SCHEMAS } from '../registry'
import { facetsHazard, hazardSchema } from './hazard'

const templates = (): Record<string, any>[] =>
  JSON.parse(readFileSync(join(__dirname, '../../../../../docs/compendium-templates/hazard.json'), 'utf8'))

const ok = (v: unknown) => hazardSchema.safeParse(v).success
const minimal = () => ({ name: 'Thin Ice', hazard_kind: 'environment', effect_md: 'It cracks.' })

describe('hazardSchema', () => {
  it('accepts a minimal hazard and the template', () => {
    expect(ok(minimal())).toBe(true)
    for (const t of templates()) expect(hazardSchema.safeParse(t).success, t.slug).toBe(true)
  })
  it('registers itself with subtype = hazard_kind', () => {
    expect(SCHEMAS.hazard).toBe(hazardSchema)
    expect(FACETS_OF.hazard).toBe(facetsHazard)
    expect(facetsHazard(minimal())).toEqual({ subtype: 'environment', parent_slug: null, level: null, rarity: null })
  })
  it('rejects hazard_kind outside the list and missing effect_md', () => {
    expect(ok({ ...minimal(), hazard_kind: 'weather' })).toBe(false)
    expect(ok({ name: 'X', hazard_kind: 'dungeon' })).toBe(false)
  })
  it('validates interval, save, damage, area and detect', () => {
    expect(
      ok({
        ...minimal(),
        interval: 'hour',
        save: { ability: 'con', dc: 10 },
        damage: [{ dice: '1d6', type: 'cold' }],
        area: { shape: 'sphere', size_ft: 20 },
        detect: { skill: 'survival', dc: 12 },
        exhaustion: 1,
        conditions: ['prone'],
        terrain: ['ice'],
      }),
    ).toBe(true)
    expect(ok({ ...minimal(), interval: 'week' })).toBe(false)
    expect(ok({ ...minimal(), damage: [{ dice: 'lots', type: 'cold' }] })).toBe(false)
    expect(ok({ ...minimal(), area: { shape: 'blob', size_ft: 20 } })).toBe(false)
    expect(ok({ ...minimal(), exhaustion: 11 })).toBe(false)
  })
})
