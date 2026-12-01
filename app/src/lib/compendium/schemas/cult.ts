import { z } from 'zod'
import { registerKind, type FacetColumns } from '../registry'
import { entryCommonShape, markdownSchema, slugSchema } from './base'
import { extraSchema } from './character-shared'

export const CULT_KINDS = ['religious', 'elemental', 'demonic', 'other'] as const

export const cultSchema = z
  .object({
    ...entryCommonShape,
    cult_kind: z.enum(CULT_KINDS).optional(),
    goals_md: markdownSchema,
    typical_members: z.string().min(1).max(2000),
    deity_slug: slugSchema.optional(),
    patron: z.string().max(200).optional(),
    alignment: z.string().max(60).optional(),
    ranks: z
      .array(z.object({ name: z.string().min(1).max(120), desc: z.string().max(2000) }).strict())
      .max(20)
      .optional(),
    signs: z.string().max(2000).optional(),
    rituals_md: markdownSchema.optional(),
    lairs_md: markdownSchema.optional(),
    hooks_table: slugSchema.optional(),
    boon_slugs: z.array(slugSchema).max(20).optional(),
    description: markdownSchema.optional(),
    extra: extraSchema.optional(),
  })
  .strict()

export type CultRecord = z.infer<typeof cultSchema>

export function facetsCult(r: Record<string, unknown>): FacetColumns {
  return {
    subtype: typeof r.cult_kind === 'string' ? r.cult_kind : 'other',
    parent_slug: null,
    level: null,
    rarity: null,
  }
}

registerKind('cult', cultSchema, facetsCult)
