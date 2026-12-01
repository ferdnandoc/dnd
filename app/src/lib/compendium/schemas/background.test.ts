import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FACETS_OF, SCHEMAS } from '../registry'
import { backgroundSchema, facetsBackground } from './background'

const template = (): Record<string, any> =>
  JSON.parse(readFileSync(join(__dirname, '../../../../../docs/compendium-templates/background.json'), 'utf8'))[0]

const ok = (v: unknown) => backgroundSchema.safeParse(v).success
const minimal = () => ({
  name: 'Acolyte',
  ability_score_options: ['int', 'wis', 'cha'],
  origin_feat_slug: 'magic-initiate-cleric',
  skill_proficiencies: ['insight', 'religion'],
})

describe('backgroundSchema', () => {
  it('accepts a minimal 2024 background', () => {
    expect(ok(minimal())).toBe(true)
  })
  it('accepts the full template', () => {
    expect(backgroundSchema.safeParse(template()).success).toBe(true)
  })
  it('registers itself', () => {
    expect(SCHEMAS.background).toBe(backgroundSchema)
    expect(FACETS_OF.background).toBe(facetsBackground)
  })
  it('rejects a 2024 background without an origin feat', () => {
    const { origin_feat_slug: _f, ...rest } = minimal()
    expect(ok(rest)).toBe(false)
    expect(ok({ ...rest, edition: '2024' })).toBe(false)
  })
  it('rejects repeated ability options', () => {
    expect(ok({ ...minimal(), ability_score_options: ['str', 'str', 'dex'] })).toBe(false)
    expect(ok({ ...minimal(), ability_score_options: ['str', 'dex'] })).toBe(false)
  })
  it('rejects skill animal-handling and a wrong count', () => {
    expect(ok({ ...minimal(), skill_proficiencies: ['insight', 'animal-handling'] })).toBe(false)
    expect(ok({ ...minimal(), skill_proficiencies: ['insight'] })).toBe(false)
    expect(ok({ ...minimal(), skill_proficiencies: ['insight', 'insight'] })).toBe(false)
  })
  it('accepts a 2014 background with a feature', () => {
    const b = { name: 'Hermit', edition: '2014', skill_proficiencies: ['medicine'], feature: { name: 'Discovery', desc: 'x' } }
    expect(ok(b)).toBe(true)
    expect(ok({ ...b, feature: undefined })).toBe(false)
  })
  it('accepts a tool choice', () => {
    expect(ok({ ...minimal(), tool_proficiency: { choose: 1, from: ['dice-set', 'dragonchess-set'] } })).toBe(true)
    expect(ok({ ...minimal(), tool_proficiency: { slug: 'x', choose: 1 } })).toBe(false)
  })
})
