import { z } from 'zod'
import { registerKind, type FacetColumns } from '../registry'
import { creatureSizeSchema, entryCommonShape, markdownSchema } from './base'
import { extraSchema } from './character-shared'
import { actionSchema } from './monster'
import { DEFAULT_IMMUNITIES, hitPointsSchema, wordListSchema } from './world-shared'

export const OBJECT_KINDS = ['object', 'siege-equipment', 'furniture', 'structure'] as const

export const objectSchema = z
  .object({
    ...entryCommonShape,
    object_kind: z.enum(OBJECT_KINDS).optional(),
    object_size: creatureSizeSchema,
    armor_class: z.number().int().min(0).max(50),
    hit_points: hitPointsSchema,
    substance: z.string().regex(/^[a-z]+(-[a-z]+)*$/, 'Use a lowercase word').max(40).optional(),
    resilience: z.enum(['fragile', 'resilient']).optional(),
    damage_threshold: z.number().int().min(0).max(1000).optional(),
    damage_immunities: wordListSchema.default(DEFAULT_IMMUNITIES),
    damage_resistances: wordListSchema.optional(),
    damage_vulnerabilities: wordListSchema.optional(),
    condition_immunities: wordListSchema.optional(),
    actions: z.array(actionSchema).max(100).optional(),
    crew: z.number().int().min(0).max(1000).optional(),
    description: markdownSchema.optional(),
    extra: extraSchema.optional(),
  })
  .strict()

export type ObjectRecord = z.infer<typeof objectSchema>

export function facetsObject(r: Record<string, unknown>): FacetColumns {
  return {
    subtype: typeof r.object_kind === 'string' ? r.object_kind : 'object',
    parent_slug: null,
    level: null,
    rarity: null,
  }
}

registerKind('object', objectSchema, facetsObject)
