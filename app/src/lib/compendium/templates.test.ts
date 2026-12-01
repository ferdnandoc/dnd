import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import './schemas/all'
import { formatZodIssues } from './schemas/base'
import { itemSchema } from './schemas/item'
import { monsterSchema } from './schemas/monster'
import { spellSchema } from './schemas/spell'
import { SCHEMAS } from './registry'

const dir = join(__dirname, '../../../../docs/compendium-templates')

const cases = [
  { file: 'monster.json', schema: monsterSchema },
  { file: 'spell.json', schema: spellSchema },
  { file: 'item.json', schema: itemSchema },
  // Categories of the generic table: every template whose kind has a registered schema.
  ...(['class', 'subclass', 'species', 'background', 'feat', 'character-option', 'class-option', 'language', 'condition', 'disease', 'action', 'hazard', 'trap', 'object', 'vehicle', 'item-property', 'table', 'deck', 'deity', 'cult', 'boon', 'gift', 'bastion-facility', 'psionic'] as const).map(
    (kind) => ({ file: `${kind}.json`, schema: SCHEMAS[kind]! }),
  ),
]

describe('compendium templates', () => {
  for (const { file, schema } of cases) {
    it(`${file} passes its schema`, () => {
      const records: Record<string, unknown>[] = JSON.parse(readFileSync(join(dir, file), 'utf8'))
      expect(records.length).toBeGreaterThan(0)
      for (const r of records) {
        const res = schema.safeParse(r)
        expect(res.success ? [] : [String(r.slug), ...formatZodIssues(res.error)]).toEqual([])
      }
    })
  }
})
