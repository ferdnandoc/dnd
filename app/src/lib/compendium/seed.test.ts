import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { isCompendiumKind, type CompendiumKind } from './kinds'
import { checkReferences } from './references'
import { SCHEMAS } from './registry'
import './schemas/all'
import { formatZodIssues } from './schemas/base'

const dir = join(__dirname, '../../../supabase/seed-data')

// Packs whose content may live in the repository: the SRD (CC-BY-4.0) and our own homebrew.
const ALLOWED_PACKS = ['srd-5-2-1', 'homebrew']

/** `monsters.json` is monster, `spells.json` spell, `items.json` and `items-magic.json` item, else `<category>.json`. */
function kindOfSeedFile(file: string): CompendiumKind | null {
  const base = file.replace(/\.json$/, '')
  if (base === 'monsters') return 'monster'
  if (base === 'spells') return 'spell'
  if (base === 'items' || base === 'items-magic') return 'item'
  return isCompendiumKind(base) ? base : null
}

type SeedFile = { file: string; kind: CompendiumKind | null; pack: string | null; records: Record<string, unknown>[] }

function readSeed(): SeedFile[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((file) => {
      const parsed: unknown = JSON.parse(readFileSync(join(dir, file), 'utf8'))
      if (Array.isArray(parsed)) return { file, kind: kindOfSeedFile(file), pack: null, records: parsed }
      const obj = parsed as { pack?: string; entries?: Record<string, unknown>[] }
      return { file, kind: kindOfSeedFile(file), pack: obj.pack ?? null, records: obj.entries ?? [] }
    })
}

/** An empty string when the pack is allowed; the problem otherwise. Files without a pack are the SRD. */
function packProblem(pack: string | null): string {
  return pack === null || ALLOWED_PACKS.includes(pack) ? '' : 'Only SRD or own content may be committed'
}

const files = readSeed()

describe('compendium seed passes the schemas', () => {
  it('has a known category for every file', () => {
    expect(files.filter((f) => !f.kind).map((f) => f.file)).toEqual([])
  })

  for (const { file, kind, records } of files) {
    if (!kind) continue

    it(`${file}: every record is valid`, () => {
      const schema = SCHEMAS[kind]
      expect(schema, `no schema for ${kind}`).toBeDefined()
      const failures: string[] = []
      for (const r of records) {
        // The seed packs are 2024, so a record without edition follows the 2024 rules.
        const res = schema!.safeParse({ edition: '2024', ...r })
        if (!res.success) failures.push(`${String(r.slug)}: ${formatZodIssues(res.error).join('; ')}`)
      }
      expect(failures).toEqual([])
    })

    it(`${file}: the text carries no broken line breaks or hyphens`, () => {
      // A written-out "\n", carriage returns, and the soft and non-breaking hyphens of text copied from a PDF.
      const broken = records.filter((r) => /\\n|\r|[\u00ad\u2010\u2011]/.test(String(r.description ?? r.description_md ?? '')))
      expect(broken.map((r) => r.slug)).toEqual([])
    })

    it(`${file}: slugs are unique`, () => {
      const slugs = records.map((r) => r.slug)
      expect(new Set(slugs).size).toBe(slugs.length)
    })

    it(`${file}: the pack is SRD or own`, () => {
      expect(packProblem(files.find((f) => f.file === file)!.pack)).toBe('')
    })
  }

  it('refuses a pack that is not SRD or homebrew', () => {
    expect(packProblem('my-books')).toBe('Only SRD or own content may be committed')
    expect(packProblem('srd-5-2-1')).toBe('')
    expect(packProblem('homebrew')).toBe('')
    expect(packProblem(null)).toBe('')
  })

  it('has no broken references across the whole seed', () => {
    const all = files.flatMap((f) => (f.kind ? f.records.map((record) => ({ kind: f.kind!, record })) : []))
    expect(checkReferences(all, new Set())).toEqual([])
  })
})
