import { z } from 'zod'
import { isCompendiumKind } from '../kinds'
import { registerKind, type FacetColumns } from '../registry'
import { entryCommonShape, markdownSchema, slugSchema } from './base'
import { extraSchema } from './character-shared'

export const TABLE_KINDS = ['random', 'reference'] as const

/** The values a die can give: `1dN` is 1 to N (N from 2 to 100) and `2d6` is 2 to 12. Any other format gives null. */
export function diceRange(dice: string): { min: number; max: number } | null {
  if (dice === '2d6') return { min: 2, max: 12 }
  const m = /^1d([1-9][0-9]{0,2})$/.exec(dice)
  if (!m) return null
  const n = Number(m[1])
  return n >= 2 && n <= 100 ? { min: 1, max: n } : null
}

const entrySchema = z
  .object({
    min: z.number().int().min(0).max(1000).optional(),
    max: z.number().int().min(0).max(1000).optional(),
    text: z.string().min(1).max(5000),
    cells: z.array(z.string().max(500)).max(20).optional(),
    ref: z
      .object({ kind: z.string().refine(isCompendiumKind, 'Unknown kind'), slug: slugSchema })
      .strict()
      .optional(),
  })
  .strict()

export const tableSchema = z
  .object({
    ...entryCommonShape,
    table_kind: z.enum(TABLE_KINDS),
    dice: z.string().max(10).optional(),
    entries: z.array(entrySchema).min(1).max(1000),
    columns: z.array(z.string().min(1).max(80)).min(1).max(20).optional(),
    roll_label: z.string().max(80).optional(),
    description: markdownSchema.optional(),
    extra: extraSchema.optional(),
  })
  .strict()
  .superRefine((t, ctx) => {
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, path, message })

    if (t.columns) {
      t.entries.forEach((e, i) => {
        if (e.cells && e.cells.length !== t.columns!.length) {
          issue(['entries', i, 'cells'], `Must have ${t.columns!.length} cells, one per column`)
        }
      })
    }

    if (t.table_kind === 'reference') {
      if (t.dice !== undefined) issue(['dice'], 'A reference table has no dice')
      t.entries.forEach((e, i) => {
        if (e.min !== undefined || e.max !== undefined) issue(['entries', i], 'A reference row has no min or max')
      })
      return
    }

    // Random table: the rows must cover the die, with no gap and no overlap.
    const range = t.dice === undefined ? null : diceRange(t.dice)
    if (!range) {
      issue(['dice'], t.dice === undefined ? 'Required in a random table' : 'Use 1dN (N from 2 to 100) or 2d6')
      return
    }
    let complete = true
    t.entries.forEach((e, i) => {
      if (e.min === undefined || e.max === undefined) {
        complete = false
        issue(['entries', i], 'Every row of a random table needs min and max')
      } else if (e.min > e.max) {
        complete = false
        issue(['entries', i, 'min'], 'Must not be greater than max')
      }
    })
    if (!complete) return
    const sorted = t.entries.map((e, i) => ({ min: e.min!, max: e.max!, i })).sort((a, b) => a.min - b.min)
    let next = range.min
    for (const r of sorted) {
      if (r.min < next) issue(['entries', r.i], `Overlaps the previous row (expected to start at ${next})`)
      else if (r.min > next) issue(['entries', r.i], `Gap: ${next} to ${r.min - 1} is not covered`)
      if (r.max > range.max) issue(['entries', r.i, 'max'], `Beyond the die (maximum ${range.max})`)
      next = Math.max(next, r.max + 1)
    }
    if (next <= range.max) issue(['entries'], `Gap: ${next} to ${range.max} is not covered`)
  })

export type TableRecord = z.infer<typeof tableSchema>

export function facetsTable(r: Record<string, unknown>): FacetColumns {
  return {
    subtype: typeof r.table_kind === 'string' ? r.table_kind : null,
    parent_slug: null,
    level: null,
    rarity: null,
  }
}

registerKind('table', tableSchema, facetsTable)
