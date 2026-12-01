import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FACETS_OF, SCHEMAS } from '../registry'
import { facetsPsionic, psionicSchema } from './psionic'

const templates = (): Record<string, any>[] =>
  JSON.parse(readFileSync(join(__dirname, '../../../../../docs/compendium-templates/psionic.json'), 'utf8'))

const ok = (v: unknown) => psionicSchema.safeParse(v).success
const mode = (amount = 1) => ({ name: 'Glow', cost: { resource: 'psi-points', amount }, desc: 'x' })
const minimal = (): Record<string, any> => ({ name: 'Lantern', psionic_kind: 'discipline', modes: [mode()] })

describe('psionicSchema', () => {
  it('accepts a minimal psionic and the template', () => {
    expect(ok(minimal())).toBe(true)
    for (const t of templates()) expect(psionicSchema.safeParse(t).success, t.slug).toBe(true)
  })
  it('registers itself with subtype = psionic_kind', () => {
    expect(SCHEMAS.psionic).toBe(psionicSchema)
    expect(FACETS_OF.psionic).toBe(facetsPsionic)
    expect(facetsPsionic(minimal())).toEqual({ subtype: 'discipline', parent_slug: null, level: null, rarity: null })
  })
  it('rejects a negative cost', () => {
    expect(ok({ ...minimal(), modes: [mode(-1)] })).toBe(false)
    expect(ok({ ...minimal(), modes: [mode(0)] })).toBe(true)
    expect(ok({ ...minimal(), modes: [{ name: 'x', cost: { resource: 'psi-points', amount: 1.5 }, desc: 'x' }] })).toBe(false)
  })
  it('validates the cost resource', () => {
    expect(ok({ ...minimal(), modes: [{ name: 'x', cost: { resource: 'mana', amount: 1 }, desc: 'x' }] })).toBe(false)
    expect(ok({ ...minimal(), modes: [{ name: 'x', cost: { resource: 'psionic-energy', amount: 1 }, desc: 'x' }] })).toBe(true)
  })
  it('needs benefits or modes', () => {
    const { modes: _m, ...rest } = minimal()
    expect(ok(rest)).toBe(false)
    expect(ok({ ...rest, benefits: [{ key: 'a', name: 'A', desc: 'x' }] })).toBe(true)
    expect(ok({ ...rest, modes: [] })).toBe(false)
  })
  it('rejects a psionic_kind outside the list', () => {
    expect(ok({ ...minimal(), psionic_kind: 'spell' })).toBe(false)
  })
  it('validates the optional fields', () => {
    expect(ok({ ...minimal(), order: 'quiet-flame', focus_md: 'x', psi_limit: 3, class_slugs: ['wizard'], prerequisite: 'Level 3' })).toBe(true)
    expect(ok({ ...minimal(), psi_limit: -1 })).toBe(false)
    expect(ok({ ...minimal(), class_slugs: ['Bad Slug'] })).toBe(false)
  })
})
