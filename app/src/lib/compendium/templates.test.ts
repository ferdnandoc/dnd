import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { formatZodIssues } from './schemas/base'
import { itemSchema } from './schemas/item'
import { monsterSchema } from './schemas/monster'
import { spellSchema } from './schemas/spell'

const dir = join(__dirname, '../../../../docs/compendium-templates')

const cases = [
  { file: 'monster.json', schema: monsterSchema },
  { file: 'spell.json', schema: spellSchema },
  { file: 'item.json', schema: itemSchema },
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
