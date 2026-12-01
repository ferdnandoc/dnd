import { z } from 'zod'
import { registerKind, type FacetColumns } from '../registry'
import { creatureSizeSchema, entryCommonShape, featureSchema, markdownSchema, slugSchema } from './base'
import { abilityScoresSchema, extraSchema } from './character-shared'

const speedValue = z.number().int().min(0).max(500)

const lineageSchema = z
  .object({
    key: slugSchema,
    name: z.string().trim().min(1).max(120),
    traits: z.array(featureSchema).max(50),
    spells: z
      .array(z.object({ spell_slug: slugSchema, level: z.number().int().min(1).max(20).optional() }).strict())
      .max(20)
      .optional(),
  })
  .strict()

export const speciesSchema = z
  .object({
    ...entryCommonShape,
    creature_type: z
      .string()
      .regex(/^[a-z]+$/, 'Invalid creature type')
      .default('humanoid'),
    size_options: z.array(creatureSizeSchema).min(1).max(6),
    speed: z
      .object({ walk: speedValue, fly: speedValue.optional(), swim: speedValue.optional(), climb: speedValue.optional() })
      .strict(),
    traits: z.array(featureSchema).max(50),
    lineage_options: z.array(lineageSchema).max(20).optional(),
    lifespan: z.string().max(300).optional(),
    languages: z
      .object({ fixed: z.array(slugSchema).max(20), choose: z.number().int().min(0).max(10) })
      .strict()
      .optional(),
    ability_score_increase: abilityScoresSchema.optional(),
    description: markdownSchema.optional(),
    extra: extraSchema.optional(),
  })
  .strict()

export type SpeciesRecord = z.infer<typeof speciesSchema>

export function facetsSpecies(_r: Record<string, unknown>): FacetColumns {
  return { subtype: null, parent_slug: null, level: null, rarity: null }
}

registerKind('species', speciesSchema, facetsSpecies)
