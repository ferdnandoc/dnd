import { z } from 'zod'
import { registerKind, type FacetColumns } from '../registry'
import { entryCommonShape, markdownSchema, skillSchema, tagSchema } from './base'
import { extraSchema } from './character-shared'
import { AREA_SHAPES, conditionKeySchema, damageListSchema, saveSchema } from './world-shared'

export const HAZARD_KINDS = ['environment', 'dungeon', 'planar', 'glossary'] as const
export const HAZARD_INTERVALS = ['turn', 'minute', 'hour', 'day'] as const

export const hazardSchema = z
  .object({
    ...entryCommonShape,
    hazard_kind: z.enum(HAZARD_KINDS),
    effect_md: markdownSchema,
    trigger: z.string().max(500).optional(),
    exposure: z.string().max(500).optional(),
    interval: z.enum(HAZARD_INTERVALS).optional(),
    save: saveSchema.optional(),
    damage: damageListSchema.optional(),
    conditions: z.array(conditionKeySchema).max(30).optional(),
    exhaustion: z.number().int().min(1).max(10).optional(),
    terrain: z.array(tagSchema).max(20).optional(),
    area: z
      .object({ shape: z.enum(AREA_SHAPES), size_ft: z.number().min(0).max(100000) })
      .strict()
      .optional(),
    detect: z.object({ skill: skillSchema, dc: z.number().int().min(1).max(40) }).strict().optional(),
    mitigation_md: markdownSchema.optional(),
    description: markdownSchema.optional(),
    extra: extraSchema.optional(),
  })
  .strict()

export type HazardRecord = z.infer<typeof hazardSchema>

export function facetsHazard(r: Record<string, unknown>): FacetColumns {
  return {
    subtype: typeof r.hazard_kind === 'string' ? r.hazard_kind : null,
    parent_slug: null,
    level: null,
    rarity: null,
  }
}

registerKind('hazard', hazardSchema, facetsHazard)
