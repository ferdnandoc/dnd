import { z } from 'zod'
import { registerKind, type FacetColumns } from '../registry'
import { effectSchema, entryCommonShape, featureSchema, markdownSchema } from './base'
import { extraSchema } from './character-shared'
import { RARITIES } from './world-shared'

export const GIFT_KINDS = ['blessing', 'charm', 'mark-of-prestige', 'training', 'piety', 'epic-boon-2014', 'other'] as const

export const giftSchema = z
  .object({
    ...entryCommonShape,
    gift_kind: z.enum(GIFT_KINDS),
    benefits: z.array(featureSchema).min(1).max(50),
    granted_by: z.string().max(500).optional(),
    uses: z
      .object({ count: z.number().int().min(1).max(1000), then: z.enum(['vanishes', 'recharges']) })
      .strict()
      .optional(),
    duration: z.string().max(200).optional(),
    effects: z.array(effectSchema).max(50).optional(),
    rarity: z.enum(RARITIES).optional(),
    description: markdownSchema.optional(),
    extra: extraSchema.optional(),
  })
  .strict()

export type GiftRecord = z.infer<typeof giftSchema>

export function facetsGift(r: Record<string, unknown>): FacetColumns {
  return {
    subtype: typeof r.gift_kind === 'string' ? r.gift_kind : null,
    parent_slug: null,
    level: null,
    rarity: typeof r.rarity === 'string' ? r.rarity : null,
  }
}

registerKind('gift', giftSchema, facetsGift)
