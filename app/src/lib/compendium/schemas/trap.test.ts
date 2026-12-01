import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FACETS_OF, SCHEMAS } from '../registry'
import { facetsTrap, trapSchema } from './trap'

const templates = (): Record<string, any>[] =>
  JSON.parse(readFileSync(join(__dirname, '../../../../../docs/compendium-templates/trap.json'), 'utf8'))

const ok = (v: unknown) => trapSchema.safeParse(v).success
const minimal = (): Record<string, any> => ({
  name: 'Falling Net',
  severity: 'nuisance',
  level_min: 1,
  level_max: 4,
  trigger: 'Tripwire.',
  duration: 'Instantaneous',
  effect_md: 'A net falls.',
})

describe('trapSchema', () => {
  it('accepts a minimal trap and the template', () => {
    expect(ok(minimal())).toBe(true)
    for (const t of templates()) expect(trapSchema.safeParse(t).success, t.slug).toBe(true)
  })
  it('registers itself with subtype = severity and level = level_min', () => {
    expect(SCHEMAS.trap).toBe(trapSchema)
    expect(FACETS_OF.trap).toBe(facetsTrap)
    expect(facetsTrap({ ...minimal(), level_min: 5, severity: 'deadly' })).toEqual({
      subtype: 'deadly',
      parent_slug: null,
      level: 5,
      rarity: null,
    })
  })
  it('rejects level_min 5 with level_max 4', () => {
    expect(ok({ ...minimal(), level_min: 5, level_max: 4 })).toBe(false)
    expect(ok({ ...minimal(), level_min: 4, level_max: 4 })).toBe(true)
  })
  it('severity depends on the edition (no edition means 2024)', () => {
    expect(ok({ ...minimal(), severity: 'deadly', edition: '2024' })).toBe(true)
    expect(ok({ ...minimal(), severity: 'setback', edition: '2024' })).toBe(false)
    expect(ok({ ...minimal(), severity: 'setback' })).toBe(false)
    expect(ok({ ...minimal(), severity: 'setback', edition: '2014' })).toBe(true)
    expect(ok({ ...minimal(), severity: 'dangerous', edition: '2014' })).toBe(true)
    expect(ok({ ...minimal(), severity: 'nuisance', edition: '2014' })).toBe(false)
    expect(ok({ ...minimal(), severity: 'catastrophic' })).toBe(false)
  })
  it('scaling bands must not overlap and must be ordered inside themselves', () => {
    const s = (...bands: [number, number][]) => ({
      ...minimal(),
      scaling: bands.map(([a, b]) => ({ level_min: a, level_max: b, dc: 12 })),
    })
    expect(ok(s([5, 10], [11, 16]))).toBe(true)
    expect(ok(s([11, 16], [5, 10]))).toBe(true)
    expect(ok(s([5, 10], [10, 16]))).toBe(false)
    expect(ok(s([8, 6]))).toBe(false)
  })
  it('validates save, attack, damage, detect, disarm and set_the_trap', () => {
    expect(
      ok({
        ...minimal(),
        save: { ability: 'dex', dc: 13 },
        attack: { bonus: 6 },
        damage: [{ dice: '2d10', type: 'piercing' }],
        conditions: ['restrained'],
        detect: [{ action: 'search', ability: 'wis', skill: 'perception', dc: 13 }],
        disarm: [{ ability: 'dex', tool: 'thieves-tools', dc: 15 }],
        set_the_trap: { ability: 'int', skill: 'investigation', dc: 12, time: '1 hour' },
        nature: 'magical',
        complexity: 'complex',
        initiative: 'Initiative count 10.',
        active_elements_md: 'x',
        dynamic_elements_md: 'y',
      }),
    ).toBe(true)
    expect(ok({ ...minimal(), nature: 'divine' })).toBe(false)
    expect(ok({ ...minimal(), detect: [{ action: 'listen', ability: 'wis', dc: 10 }] })).toBe(false)
    expect(ok({ ...minimal(), set_the_trap: { ability: 'int', skill: 'investigation', dc: 12 } })).toBe(false)
  })
  it('requires the essential fields', () => {
    for (const k of ['severity', 'level_min', 'level_max', 'trigger', 'duration', 'effect_md']) {
      const m = minimal()
      delete m[k]
      expect(ok(m), k).toBe(false)
    }
  })
})
