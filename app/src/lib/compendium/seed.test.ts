import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { formatZodIssues } from './schemas/base'
import { itemSchema } from './schemas/item'
import { monsterSchema } from './schemas/monster'
import { spellSchema } from './schemas/spell'

const dir = join(__dirname, '../../../supabase/seed-data')

const cases = [
  { file: 'monsters.json', schema: monsterSchema },
  { file: 'spells.json', schema: spellSchema },
  { file: 'items.json', schema: itemSchema },
]

describe('compendium seed passes the schemas', () => {
  for (const { file, schema } of cases) {
    const records: Record<string, unknown>[] = JSON.parse(readFileSync(join(dir, file), 'utf8'))

    it(`${file}: every record is valid`, () => {
      const failures: string[] = []
      for (const r of records) {
        const res = schema.safeParse(r)
        if (!res.success) failures.push(`${String(r.slug)}: ${formatZodIssues(res.error).join('; ')}`)
      }
      expect(failures).toEqual([])
    })

    it(`${file}: slugs are unique`, () => {
      const slugs = records.map((r) => r.slug)
      expect(new Set(slugs).size).toBe(slugs.length)
    })
  }
})
