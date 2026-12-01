import { z } from 'zod'
import { registerKind, type FacetColumns } from '../registry'
import { entryCommonShape, markdownSchema } from './base'
import { extraSchema } from './character-shared'
import { normalizeFacet } from './world-shared'

export const DEITY_RANKS = ['greater', 'intermediate', 'lesser', 'quasi'] as const

export const deitySchema = z
  .object({
    ...entryCommonShape,
    pantheon: z.string().trim().min(1).max(80),
    alignment: z.string().trim().min(1).max(60),
    domains: z.array(z.string().trim().min(1).max(60)).min(1).max(10),
    rank: z.enum(DEITY_RANKS).optional(),
    symbol: z.string().max(300).optional(),
    province: z.string().max(500).optional(),
    titles: z.array(z.string().min(1).max(120)).max(20).optional(),
    worshipers: z.string().max(1000).optional(),
    holy_days: z.string().max(1000).optional(),
    description: markdownSchema.optional(),
    extra: extraSchema.optional(),
  })
  .strict()

export type DeityRecord = z.infer<typeof deitySchema>

export function facetsDeity(r: Record<string, unknown>): FacetColumns {
  return {
    subtype: typeof r.pantheon === 'string' ? normalizeFacet(r.pantheon) : null,
    parent_slug: null,
    level: null,
    rarity: null,
  }
}

registerKind('deity', deitySchema, facetsDeity)
