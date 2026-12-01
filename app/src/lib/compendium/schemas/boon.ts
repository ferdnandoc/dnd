import { z } from 'zod'
import { registerKind, type FacetColumns } from '../registry'
import { effectSchema, entryCommonShape, featureSchema, markdownSchema } from './base'
import { extraSchema } from './character-shared'

export const BOON_KINDS = ['demonic', 'fiendish', 'celestial', 'fey', 'elemental', 'other'] as const

export const boonSchema = z
  .object({
    ...entryCommonShape,
    boon_kind: z.enum(BOON_KINDS).optional(),
    granted_by: z.string().min(1).max(500),
    benefits: z.array(featureSchema).min(1).max(50),
    requirements_md: markdownSchema.optional(),
    drawbacks_md: markdownSchema.optional(),
    duration: z.string().max(200).optional(),
    revocation_md: markdownSchema.optional(),
    effects: z.array(effectSchema).max(50).optional(),
    description: markdownSchema.optional(),
    extra: extraSchema.optional(),
  })
  .strict()

export type BoonRecord = z.infer<typeof boonSchema>

export function facetsBoon(r: Record<string, unknown>): FacetColumns {
  return {
    subtype: typeof r.boon_kind === 'string' ? r.boon_kind : 'other',
    parent_slug: null,
    level: null,
    rarity: null,
  }
}

registerKind('boon', boonSchema, facetsBoon)
