import { z } from 'zod'
import { registerKind, type FacetColumns } from '../registry'
import { diceSchema, entryCommonShape, markdownSchema, slugSchema } from './base'
import { extraSchema } from './character-shared'
import { diceRange } from './table'
import { RARITIES } from './world-shared'

const cardSchema = z
  .object({
    key: slugSchema,
    name: z.string().trim().min(1).max(120),
    effect_md: markdownSchema,
    count: z.number().int().min(1).max(100).optional(),
  })
  .strict()

const variantSchema = z
  .object({
    key: slugSchema,
    name: z.string().trim().min(1).max(120),
    card_keys: z.array(slugSchema).min(1).max(100),
  })
  .strict()

export const deckSchema = z
  .object({
    ...entryCommonShape,
    cards: z.array(cardSchema).min(1).max(100),
    draw_rules_md: markdownSchema.optional(),
    variants: z.array(variantSchema).max(10).optional(),
    draw_die: diceSchema.optional(),
    item_slug: slugSchema.optional(),
    rarity: z.enum(RARITIES).optional(),
    description: markdownSchema.optional(),
    extra: extraSchema.optional(),
  })
  .strict()
  .superRefine((d, ctx) => {
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, path, message })
    const keys = new Set<string>()
    d.cards.forEach((c, i) => {
      if (keys.has(c.key)) issue(['cards', i, 'key'], `Repeated card key "${c.key}"`)
      keys.add(c.key)
    })
    const variantKeys = new Set<string>()
    d.variants?.forEach((v, i) => {
      if (variantKeys.has(v.key)) issue(['variants', i, 'key'], `Repeated variant key "${v.key}"`)
      variantKeys.add(v.key)
      v.card_keys.forEach((k, j) => {
        if (!keys.has(k)) issue(['variants', i, 'card_keys', j], `Unknown card key "${k}"`)
      })
    })
    if (d.draw_die !== undefined) {
      const range = diceRange(d.draw_die)
      const total = d.cards.reduce((n, c) => n + (c.count ?? 1), 0)
      if (!range) issue(['draw_die'], 'Use 1dN (N from 2 to 100) or 2d6')
      else if (range.max - range.min + 1 < total) {
        issue(['draw_die'], `${d.draw_die} cannot reach all ${total} cards`)
      }
    }
  })

export type DeckRecord = z.infer<typeof deckSchema>

export function facetsDeck(r: Record<string, unknown>): FacetColumns {
  return {
    subtype: null,
    parent_slug: null,
    level: null,
    rarity: typeof r.rarity === 'string' ? r.rarity : null,
  }
}

registerKind('deck', deckSchema, facetsDeck)
