import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FACETS_OF, SCHEMAS } from '../registry'
import { facetsSpecies, speciesSchema } from './species'

const template = (): Record<string, any> =>
  JSON.parse(readFileSync(join(__dirname, '../../../../../docs/compendium-templates/species.json'), 'utf8'))[0]

const ok = (v: unknown) => speciesSchema.safeParse(v).success
const minimal = () => ({ name: 'Human', size_options: ['medium', 'small'], speed: { walk: 30 }, traits: [] })

describe('speciesSchema', () => {
  it('accepts a minimal species and defaults the creature type', () => {
    const res = speciesSchema.safeParse(minimal())
    expect(res.success).toBe(true)
    expect(res.success && res.data.creature_type).toBe('humanoid')
  })
  it('accepts the full template', () => {
    expect(speciesSchema.safeParse(template()).success).toBe(true)
  })
  it('registers itself', () => {
    expect(SCHEMAS.species).toBe(speciesSchema)
    expect(FACETS_OF.species).toBe(facetsSpecies)
  })
  it('rejects size colossal', () => {
    expect(ok({ ...minimal(), size_options: ['colossal'] })).toBe(false)
    expect(ok({ ...minimal(), size_options: [] })).toBe(false)
  })
  it('accepts lineage options with traits and spells', () => {
    const lineage = {
      key: 'high-elf',
      name: 'High Elf',
      traits: [{ key: 'high-elf-lineage', name: 'High Elf Lineage', desc: 'x' }],
      spells: [{ spell_slug: 'prestidigitation' }],
    }
    expect(ok({ ...minimal(), lineage_options: [lineage] })).toBe(true)
    expect(ok({ ...minimal(), lineage_options: [{ ...lineage, key: 'High Elf' }] })).toBe(false)
  })
  it('accepts a 2014 language block and rejects unknown speed keys', () => {
    expect(ok({ ...minimal(), languages: { fixed: ['common'], choose: 1 } })).toBe(true)
    expect(ok({ ...minimal(), speed: { walk: 30, run: 40 } })).toBe(false)
  })
})
