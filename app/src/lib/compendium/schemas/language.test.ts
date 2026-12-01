import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FACETS_OF, SCHEMAS } from '../registry'
import { facetsLanguage, languageSchema } from './language'

const template = (): Record<string, any> =>
  JSON.parse(readFileSync(join(__dirname, '../../../../../docs/compendium-templates/language.json'), 'utf8'))[0]

const ok = (v: unknown) => languageSchema.safeParse(v).success
const minimal = () => ({ name: 'Dwarvish', language_rarity: 'standard', typical_speakers: 'Dwarves' })

describe('languageSchema', () => {
  it('accepts a minimal language', () => {
    expect(ok(minimal())).toBe(true)
  })
  it('accepts the full template', () => {
    expect(languageSchema.safeParse(template()).success).toBe(true)
  })
  it('registers itself with subtype = language_rarity', () => {
    expect(SCHEMAS.language).toBe(languageSchema)
    expect(FACETS_OF.language).toBe(facetsLanguage)
    expect(facetsLanguage(minimal())).toEqual({ subtype: 'standard', parent_slug: null, level: null, rarity: null })
  })
  it('rejects language_rarity common', () => {
    expect(ok({ ...minimal(), language_rarity: 'common' })).toBe(false)
  })
  it('accepts secret languages, dialects and sign language', () => {
    expect(ok({ ...minimal(), language_rarity: 'secret', dialects: ['Aquan', 'Auran'], sign_language: false })).toBe(true)
  })
  it('requires typical_speakers', () => {
    expect(ok({ name: 'X', language_rarity: 'rare' })).toBe(false)
  })
})
