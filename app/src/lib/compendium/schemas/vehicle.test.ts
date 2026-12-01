import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FACETS_OF, SCHEMAS } from '../registry'
import { facetsVehicle, vehicleSchema } from './vehicle'

const templates = (): Record<string, any>[] =>
  JSON.parse(readFileSync(join(__dirname, '../../../../../docs/compendium-templates/vehicle.json'), 'utf8'))

const ok = (v: unknown) => vehicleSchema.safeParse(v).success
const minimal = (): Record<string, any> => ({
  name: 'Rowboat',
  vehicle_kind: 'water',
  speed: { mph: 1.5 },
  armor_class: 11,
  hit_points: 50,
  crew: 1,
  passengers: 3,
  cargo_tons: 0.1,
})

describe('vehicleSchema', () => {
  it('accepts a minimal vehicle and the template', () => {
    expect(ok(minimal())).toBe(true)
    for (const t of templates()) expect(vehicleSchema.safeParse(t).success, t.slug).toBe(true)
  })
  it('registers itself with subtype = vehicle_kind', () => {
    expect(SCHEMAS.vehicle).toBe(vehicleSchema)
    expect(FACETS_OF.vehicle).toBe(facetsVehicle)
    expect(facetsVehicle(minimal())).toEqual({ subtype: 'water', parent_slug: null, level: null, rarity: null })
  })
  it('rejects a vehicle without hit_points', () => {
    const m = minimal()
    delete m.hit_points
    expect(ok(m)).toBe(false)
  })
  it('requires the other essential fields too', () => {
    for (const k of ['vehicle_kind', 'speed', 'armor_class', 'crew', 'passengers', 'cargo_tons']) {
      const m = minimal()
      delete m[k]
      expect(ok(m), k).toBe(false)
    }
  })
  it('speed needs at least one valid mode', () => {
    expect(ok({ ...minimal(), speed: {} })).toBe(false)
    expect(ok({ ...minimal(), speed: { walk_ft: 30 } })).toBe(true)
    expect(ok({ ...minimal(), speed: { mph: 2, warp: 9 } })).toBe(false)
  })
  it('validates vehicle_kind', () => {
    expect(ok({ ...minimal(), vehicle_kind: 'space' })).toBe(false)
    expect(ok({ ...minimal(), vehicle_kind: 'air' })).toBe(true)
  })
  it('token_size is a size from large up or a cell count from 1 to 20', () => {
    expect(ok({ ...minimal(), token_size: 'huge' })).toBe(true)
    expect(ok({ ...minimal(), token_size: 'small' })).toBe(false)
    expect(ok({ ...minimal(), token_size: { cells: 20 } })).toBe(true)
    expect(ok({ ...minimal(), token_size: { cells: 21 } })).toBe(false)
    expect(ok({ ...minimal(), token_size: { cells: 0 } })).toBe(false)
  })
  it('uses the monster action format and validates components', () => {
    const action = { name: 'Ballista', desc: 'x', kind: 'attack', attack_bonus: 6 }
    expect(ok({ ...minimal(), actions: [action] })).toBe(true)
    expect(ok({ ...minimal(), actions: [{ name: 'x' }] })).toBe(false)
    expect(ok({ ...minimal(), components: [{ name: 'Hull', armor_class: 15, hit_points: 300 }] })).toBe(true)
    expect(ok({ ...minimal(), components: [{ name: 'Hull', armor_class: 15 }] })).toBe(false)
  })
  it('validates dimensions, item_slug and pace', () => {
    expect(ok({ ...minimal(), dimensions: { length_ft: 120, width_ft: 20 }, item_slug: 'srd_rowboat', travel_pace: 24 })).toBe(true)
    expect(ok({ ...minimal(), item_slug: 'Bad Slug' })).toBe(false)
    expect(ok({ ...minimal(), dimensions: { length_ft: 120 } })).toBe(false)
  })
})
