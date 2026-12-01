import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FACETS_OF, SCHEMAS } from '../registry'
import { classSchema, facetsClass } from './class'

const fighter = (): Record<string, any> =>
  JSON.parse(readFileSync(join(__dirname, '../../../../../docs/compendium-templates/class.json'), 'utf8'))[0]

const ok = (v: unknown) => classSchema.safeParse(v).success

function minimal() {
  const progression = Array.from({ length: 20 }, (_, i) => ({
    level: i + 1,
    proficiency_bonus: 2 + Math.floor(i / 4),
    features: i === 0 ? ['rage'] : [],
  }))
  return {
    name: 'Barbarian',
    hit_die: 12,
    primary_abilities: ['str'],
    saving_throw_proficiencies: ['str', 'con'],
    skill_choices: { count: 2, from: ['athletics', 'survival'] },
    armor_proficiencies: ['light'],
    weapon_proficiencies: ['simple'],
    starting_equipment: [],
    subclass_level: 3,
    progression,
    features: [{ key: 'rage', name: 'Rage', level: 1, desc: 'x' }],
  }
}

describe('classSchema', () => {
  it('accepts a minimal class', () => {
    expect(ok(minimal())).toBe(true)
  })
  it('accepts the full template', () => {
    expect(classSchema.safeParse(fighter()).success).toBe(true)
  })
  it('registers itself with its facets', () => {
    expect(SCHEMAS.class).toBe(classSchema)
    expect(FACETS_OF.class).toBe(facetsClass)
    expect(facetsClass(fighter())).toEqual({ subtype: null, parent_slug: null, level: null, rarity: null })
  })
  it('rejects 19 levels', () => {
    const c = minimal()
    c.progression.pop()
    expect(ok(c)).toBe(false)
  })
  it('rejects levels out of order', () => {
    const c = minimal()
    c.progression[4].level = 9
    expect(ok(c)).toBe(false)
  })
  it('rejects a wrong proficiency bonus at level 5', () => {
    const c = minimal()
    c.progression[4].proficiency_bonus = 2
    expect(ok(c)).toBe(false)
  })
  it('rejects a progression feature that is not in features', () => {
    const c = fighter()
    c.features = c.features.filter((f: { key: string }) => f.key !== 'extra-attack')
    const res = classSchema.safeParse(c)
    expect(res.success).toBe(false)
    expect(JSON.stringify(res.error?.issues)).toContain('extra-attack')
  })
  it('rejects hit_die 7', () => {
    expect(ok({ ...minimal(), hit_die: 7 })).toBe(false)
  })
  it('requires two different saving throws', () => {
    expect(ok({ ...minimal(), saving_throw_proficiencies: ['str', 'str'] })).toBe(false)
    expect(ok({ ...minimal(), saving_throw_proficiencies: ['str'] })).toBe(false)
  })
  it('rejects subclass_level out of 1 to 20', () => {
    expect(ok({ ...minimal(), subclass_level: 0 })).toBe(false)
    expect(ok({ ...minimal(), subclass_level: 21 })).toBe(false)
  })
  it('rejects a skill with a dash', () => {
    expect(ok({ ...minimal(), skill_choices: { count: 1, from: ['animal-handling'] } })).toBe(false)
  })
  it('checks the spellcasting arrays', () => {
    const slots = Array(20).fill(0)
    const sc = { ability: 'wis', kind: 'prepared', cantrips_known: slots, slots: { '1': slots } }
    expect(ok({ ...minimal(), spellcasting: sc })).toBe(true)
    expect(ok({ ...minimal(), spellcasting: { ...sc, cantrips_known: Array(19).fill(0) } })).toBe(false)
    expect(ok({ ...minimal(), spellcasting: { ...sc, slots: { '1': Array(20).fill(31) } } })).toBe(false)
    expect(ok({ ...minimal(), spellcasting: { ...sc, slots: { '10': slots } } })).toBe(false)
  })
  it('rejects unknown keys but accepts extra', () => {
    expect(ok({ ...minimal(), foo: 1 })).toBe(false)
    expect(ok({ ...minimal(), extra: { foo: 1 } })).toBe(true)
  })
})
