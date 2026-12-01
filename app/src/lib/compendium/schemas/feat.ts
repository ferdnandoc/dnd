import { z } from 'zod'
import { registerKind, type FacetColumns } from '../registry'
import { abilitySchema, entryCommonShape, featureSchema, markdownSchema, slugSchema } from './base'
import { abilityScoresSchema, extraSchema } from './character-shared'

export const FEAT_CATEGORIES = ['origin', 'general', 'fighting-style', 'epic-boon'] as const

const prerequisiteRuleSchema = z
  .object({
    level: z.number().int().min(1).max(20).optional(),
    abilities: abilityScoresSchema.optional(),
    feats: z.array(slugSchema).max(10).optional(),
    class_feature: z.string().max(200).optional(),
    spellcasting: z.boolean().optional(),
    proficiency: z.string().max(200).optional(),
  })
  .strict()

export const featSchema = z
  .object({
    ...entryCommonShape,
    feat_category: z.enum(FEAT_CATEGORIES),
    benefits: z.array(featureSchema).min(1).max(50),
    prerequisite: z.string().max(500).nullable().optional(),
    prerequisite_rule: prerequisiteRuleSchema.nullable().optional(),
    repeatable: z.boolean().optional(),
    ability_score_increase: z
      .object({
        options: z.array(abilitySchema).min(1).max(6),
        amount: z.number().int().min(1).max(4).optional(),
        max: z.number().int().min(1).max(30).optional(),
      })
      .strict()
      .nullable()
      .optional(),
    description: markdownSchema.optional(),
    extra: extraSchema.optional(),
  })
  .strict()
  .superRefine((f, ctx) => {
    if (f.edition === '2014' && f.feat_category !== 'general') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['feat_category'],
        message: 'A 2014 feat is always general',
      })
    }
  })

export type FeatRecord = z.infer<typeof featSchema>

export function facetsFeat(r: Record<string, unknown>): FacetColumns {
  const rule = r.prerequisite_rule as { level?: number } | null | undefined
  return {
    subtype: typeof r.feat_category === 'string' ? r.feat_category : null,
    parent_slug: null,
    level: typeof rule?.level === 'number' ? rule.level : null,
    rarity: null,
  }
}

registerKind('feat', featSchema, facetsFeat)
