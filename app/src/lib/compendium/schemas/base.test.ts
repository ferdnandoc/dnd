import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import {
  abilitySchema,
  choiceSchema,
  creatureSizeSchema,
  damageSchema,
  diceSchema,
  editionSchema,
  effectSchema,
  entryCommonShape,
  featureSchema,
  formatZodIssues,
  markdownSchema,
  nameSchema,
  relationSchema,
  skillSchema,
  slugSchema,
  tagSchema,
} from './base'

const ok = (s: z.ZodTypeAny, v: unknown) => s.safeParse(v).success

describe('slugSchema', () => {
  it('accepts valid slugs', () => {
    for (const s of ['fireball', 'srd_longsword', 'homebrew_lantern-of-embers', 'a']) {
      expect(ok(slugSchema, s), s).toBe(true)
    }
  })
  it('rejects invalid slugs', () => {
    for (const s of ['Fireball', 'fire ball', '-x', 'x-', 'x--y', '', 'a'.repeat(121)]) {
      expect(ok(slugSchema, s), s).toBe(false)
    }
  })
  it('accepts 120 characters', () => {
    expect(ok(slugSchema, 'a'.repeat(120))).toBe(true)
  })
})

describe('simple schemas', () => {
  it('nameSchema trims and bounds', () => {
    expect(nameSchema.parse('  Goblin ')).toBe('Goblin')
    expect(ok(nameSchema, '   ')).toBe(false)
    expect(ok(nameSchema, 'x'.repeat(121))).toBe(false)
  })
  it('editionSchema', () => {
    expect(ok(editionSchema, '2024')).toBe(true)
    expect(ok(editionSchema, '2014')).toBe(true)
    expect(ok(editionSchema, '2000')).toBe(false)
  })
  it('tagSchema', () => {
    expect(ok(tagSchema, 'fire-damage')).toBe(true)
    expect(ok(tagSchema, 'Fire')).toBe(false)
    expect(ok(tagSchema, 'a'.repeat(41))).toBe(false)
  })
  it('diceSchema', () => {
    for (const d of ['1d6', '2d10+5', '10d6-1']) expect(ok(diceSchema, d), d).toBe(true)
    for (const d of ['d6', '1d', '1 d6', '1d6+']) expect(ok(diceSchema, d), d).toBe(false)
  })
  it('abilitySchema', () => {
    expect(ok(abilitySchema, 'str')).toBe(true)
    expect(ok(abilitySchema, 'luck')).toBe(false)
  })
  it('skillSchema uses the SKILLS keys', () => {
    expect(ok(skillSchema, 'animal_handling')).toBe(true)
    expect(ok(skillSchema, 'animal-handling')).toBe(false)
  })
  it('creatureSizeSchema', () => {
    expect(ok(creatureSizeSchema, 'gargantuan')).toBe(true)
    expect(ok(creatureSizeSchema, 'colossal')).toBe(false)
  })
  it('damageSchema', () => {
    expect(ok(damageSchema, { dice: '1d6+2', type: 'slashing' })).toBe(true)
    expect(ok(damageSchema, { dice: '1d6', type: 'Slashing' })).toBe(false)
    expect(ok(damageSchema, { dice: '1d6', type: 'fire', x: 1 })).toBe(false)
  })
  it('markdownSchema', () => {
    expect(ok(markdownSchema, 'x'.repeat(100000))).toBe(true)
    expect(ok(markdownSchema, 'x'.repeat(100001))).toBe(false)
  })
})

describe('relationSchema', () => {
  it('accepts a known kind', () => {
    expect(ok(relationSchema, { type: 'grants', kind: 'feat', slug: 'alert' })).toBe(true)
  })
  it('rejects unknown kind, type and extra keys', () => {
    expect(ok(relationSchema, { type: 'grants', kind: 'weapon', slug: 'alert' })).toBe(false)
    expect(ok(relationSchema, { type: 'owns', kind: 'feat', slug: 'alert' })).toBe(false)
    expect(ok(relationSchema, { type: 'grants', kind: 'feat', slug: 'alert', x: 1 })).toBe(false)
  })
})

describe('featureSchema', () => {
  it('accepts the minimum', () => {
    expect(ok(featureSchema, { key: 'rage', name: 'Rage', desc: '...' })).toBe(true)
  })
  it('accepts uses, choices and effects', () => {
    expect(
      ok(featureSchema, {
        key: 'rage',
        name: 'Rage',
        level: 1,
        desc: 'd',
        uses: { count: 2, recharge: 'long' },
        choices: [{ id: 'c', type: 'skill', count: 1 }],
        effects: [{ type: 'resistance', damage: 'fire' }],
      }),
    ).toBe(true)
  })
  it('rejects bad recharge, bad key and extra keys', () => {
    expect(ok(featureSchema, { key: 'rage', name: 'Rage', desc: 'd', uses: { recharge: 'weekly' } })).toBe(false)
    expect(ok(featureSchema, { key: 'Rage', name: 'Rage', desc: 'd' })).toBe(false)
    expect(ok(featureSchema, { key: 'rage', name: 'Rage', desc: 'd', foo: 1 })).toBe(false)
  })
})

describe('choiceSchema', () => {
  it('accepts a skill choice', () => {
    expect(ok(choiceSchema, { id: 'l1-skills', type: 'skill', count: 2, from: ['athletics', 'perception'] })).toBe(true)
  })
  it('accepts a filter', () => {
    expect(ok(choiceSchema, { id: 'f', type: 'feat', count: 1, filter: { kind: 'feat', subtype: 'origin' } })).toBe(true)
  })
  it('rejects count 0 and unknown type', () => {
    expect(ok(choiceSchema, { id: 'x', type: 'skill', count: 0 })).toBe(false)
    expect(ok(choiceSchema, { id: 'x', type: 'magic', count: 1 })).toBe(false)
  })
})

describe('effectSchema', () => {
  it('accepts known types and passes extra keys through', () => {
    const r = effectSchema.safeParse({ type: 'sense', sense: 'darkvision', range_ft: 60 })
    expect(r.success).toBe(true)
    if (r.success) expect(r.data).toEqual({ type: 'sense', sense: 'darkvision', range_ft: 60 })
  })
  it('rejects unknown types', () => {
    expect(ok(effectSchema, { type: 'magic' })).toBe(false)
  })
})

describe('entryCommonShape', () => {
  const schema = z.object(entryCommonShape).strict()
  it('accepts only a name', () => {
    expect(ok(schema, { name: 'Alert' })).toBe(true)
  })
  it('accepts a full record', () => {
    expect(
      ok(schema, {
        slug: 'alert',
        name: 'Alert',
        name_pt: 'Alerta',
        edition: '2024',
        source: 'SRD 5.2.1',
        summary: 's',
        tags: ['origin'],
        relations: [{ type: 'see-also', kind: 'feat', slug: 'x' }],
        schema_version: 1,
        category: 'feat',
        kind: 'feat',
        data: { a: 1 },
      }),
    ).toBe(true)
  })
  it('rejects bad values', () => {
    expect(ok(schema, { name: 'A', summary: 'x'.repeat(501) })).toBe(false)
    expect(ok(schema, { name: 'A', source: 'x'.repeat(201) })).toBe(false)
    expect(ok(schema, { name: 'A', tags: Array(21).fill('a') })).toBe(false)
    expect(ok(schema, { name: 'A', schema_version: 0 })).toBe(false)
    expect(ok(schema, { name: 'A', name_pt: '' })).toBe(false)
  })
  it('allows null name_pt', () => {
    expect(ok(schema, { name: 'A', name_pt: null })).toBe(true)
  })
})

describe('formatZodIssues', () => {
  it('formats nested paths', () => {
    const s = z.object({ progression: z.array(z.object({ level: z.number() })) })
    const r = s.safeParse({ progression: [{ level: 1 }, { level: 2 }, { level: 3 }, { level: 'x' }] })
    expect(r.success).toBe(false)
    if (!r.success) {
      const out = formatZodIssues(r.error)
      expect(out).toHaveLength(1)
      expect(out[0].startsWith('progression.3.level: ')).toBe(true)
    }
  })
  it('uses (root) for an empty path', () => {
    const r = z.string().safeParse(1)
    if (!r.success) expect(formatZodIssues(r.error)[0].startsWith('(root): ')).toBe(true)
  })
})
