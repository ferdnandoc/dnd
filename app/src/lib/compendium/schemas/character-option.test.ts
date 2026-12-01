import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FACETS_OF, SCHEMAS } from '../registry'
import { characterOptionSchema, facetsCharacterOption } from './character-option'

const template = (): Record<string, any> =>
  JSON.parse(readFileSync(join(__dirname, '../../../../../docs/compendium-templates/character-option.json'), 'utf8'))[0]

const ok = (v: unknown) => characterOptionSchema.safeParse(v).success
const minimal = () => ({ name: 'Point Buy', option_kind: 'ability-generation', rules_md: 'Spend 27 points.' })

describe('characterOptionSchema', () => {
  it('accepts a minimal option and defaults dm_approval', () => {
    const res = characterOptionSchema.safeParse(minimal())
    expect(res.success).toBe(true)
    expect(res.success && res.data.dm_approval).toBe(true)
  })
  it('accepts the full template', () => {
    expect(characterOptionSchema.safeParse(template()).success).toBe(true)
  })
  it('registers itself with subtype = option_kind', () => {
    expect(SCHEMAS['character-option']).toBe(characterOptionSchema)
    expect(FACETS_OF['character-option']).toBe(facetsCharacterOption)
    expect(facetsCharacterOption(minimal()).subtype).toBe('ability-generation')
  })
  it('rejects option_kind spell', () => {
    expect(ok({ ...minimal(), option_kind: 'spell' })).toBe(false)
  })
  it('requires features or rules_md', () => {
    expect(ok({ name: 'X', option_kind: 'other' })).toBe(false)
    expect(ok({ name: 'X', option_kind: 'other', features: [{ key: 'a', name: 'A', desc: 'x' }] })).toBe(true)
  })
  it('rejects an unknown applies_to kind', () => {
    expect(ok({ ...minimal(), applies_to: { kinds: ['monster'] } })).toBe(false)
  })
})
