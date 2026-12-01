import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FACETS_OF, SCHEMAS } from '../registry'
import { actionEntrySchema, facetsAction } from './action'

const templates = (): Record<string, any>[] =>
  JSON.parse(readFileSync(join(__dirname, '../../../../../docs/compendium-templates/action.json'), 'utf8'))

const ok = (v: unknown) => actionEntrySchema.safeParse(v).success
const minimal = () => ({ name: 'Dash', action_time: 'action', rules_md: 'Move more.' })

describe('actionEntrySchema', () => {
  it('accepts a minimal action and the template', () => {
    expect(ok(minimal())).toBe(true)
    for (const t of templates()) expect(actionEntrySchema.safeParse(t).success, t.slug).toBe(true)
  })
  it('registers itself with subtype = action_time', () => {
    expect(SCHEMAS.action).toBe(actionEntrySchema)
    expect(FACETS_OF.action).toBe(facetsAction)
    expect(facetsAction({ ...minimal(), action_time: 'bonus-action' }).subtype).toBe('bonus-action')
  })
  it('rejects action_time swift', () => {
    expect(ok({ ...minimal(), action_time: 'swift' })).toBe(false)
  })
  it('accepts every time of the list', () => {
    for (const t of ['action', 'bonus-action', 'reaction', 'free', 'none']) expect(ok({ ...minimal(), action_time: t })).toBe(true)
  })
  it('validates the check', () => {
    expect(ok({ ...minimal(), check: { ability: 'dex', skill: 'stealth', dc: 15 } })).toBe(true)
    expect(ok({ ...minimal(), check: { ability: 'dex', skill: 'sneaking' } })).toBe(false)
    expect(ok({ ...minimal(), check: { skill: 'stealth' } })).toBe(false)
  })
  it('validates related conditions and combat_only', () => {
    expect(ok({ ...minimal(), related_conditions: ['hidden', 'invisible'], combat_only: false })).toBe(true)
    expect(ok({ ...minimal(), related_conditions: ['Hidden Now'] })).toBe(false)
  })
  it('requires rules_md', () => {
    expect(ok({ name: 'X', action_time: 'action' })).toBe(false)
  })
})
