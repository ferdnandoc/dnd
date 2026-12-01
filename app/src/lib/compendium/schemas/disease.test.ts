import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FACETS_OF, SCHEMAS } from '../registry'
import { diseaseSchema, facetsDisease } from './disease'

const templates = (): Record<string, any>[] =>
  JSON.parse(readFileSync(join(__dirname, '../../../../../docs/compendium-templates/disease.json'), 'utf8'))

const ok = (v: unknown) => diseaseSchema.safeParse(v).success
const minimal = () => ({ name: 'Sight Rot', disease_kind: 'disease', effect_md: 'Blindness.' })

describe('diseaseSchema', () => {
  it('accepts a minimal disease and the template', () => {
    expect(ok(minimal())).toBe(true)
    for (const t of templates()) expect(diseaseSchema.safeParse(t).success, t.slug).toBe(true)
  })
  it('registers itself with subtype = disease_kind', () => {
    expect(SCHEMAS.disease).toBe(diseaseSchema)
    expect(FACETS_OF.disease).toBe(facetsDisease)
    expect(facetsDisease(minimal())).toEqual({ subtype: 'disease', parent_slug: null, level: null, rarity: null })
  })
  it('requires disease_kind from the list and effect_md', () => {
    expect(ok({ ...minimal(), disease_kind: 'plague' })).toBe(false)
    expect(ok({ name: 'X', disease_kind: 'curse' })).toBe(false)
    expect(ok({ ...minimal(), disease_kind: 'madness' })).toBe(true)
  })
  it('validates the save', () => {
    expect(ok({ ...minimal(), save: { ability: 'con', dc: 15 } })).toBe(true)
    expect(ok({ ...minimal(), save: { ability: 'luck', dc: 15 } })).toBe(false)
    expect(ok({ ...minimal(), save: { ability: 'con' } })).toBe(false)
  })
  it('rejects unknown keys', () => {
    expect(ok({ ...minimal(), foo: 1 })).toBe(false)
  })
})
