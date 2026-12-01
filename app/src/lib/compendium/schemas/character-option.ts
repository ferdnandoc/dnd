import { z } from 'zod'
import { registerKind, type FacetColumns } from '../registry'
import { choiceSchema, entryCommonShape, featureSchema, markdownSchema, slugSchema } from './base'
import { extraSchema } from './character-shared'

export const CHARACTER_OPTION_KINDS = [
  'lineage',
  'origin',
  'ability-generation',
  'background-rule',
  'starting-option',
  'other',
] as const

export const characterOptionSchema = z
  .object({
    ...entryCommonShape,
    option_kind: z.enum(CHARACTER_OPTION_KINDS),
    features: z.array(featureSchema).max(50).optional(),
    rules_md: markdownSchema.optional(),
    applies_to: z
      .object({
        kinds: z.array(z.enum(['species', 'background', 'class'])).min(1).max(3),
        slugs: z.array(slugSchema).max(100).optional(),
      })
      .strict()
      .optional(),
    replaces: z.string().max(500).optional(),
    choices: z.array(choiceSchema).max(50).optional(),
    dm_approval: z.boolean().default(true),
    description: markdownSchema.optional(),
    extra: extraSchema.optional(),
  })
  .strict()
  .superRefine((o, ctx) => {
    const hasFeatures = !!o.features && o.features.length > 0
    const hasRules = !!o.rules_md && o.rules_md.trim() !== ''
    if (!hasFeatures && !hasRules) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rules_md'],
        message: 'Either features or rules_md is required',
      })
    }
  })

export type CharacterOptionRecord = z.infer<typeof characterOptionSchema>

export function facetsCharacterOption(r: Record<string, unknown>): FacetColumns {
  return {
    subtype: typeof r.option_kind === 'string' ? r.option_kind : null,
    parent_slug: null,
    level: null,
    rarity: null,
  }
}

registerKind('character-option', characterOptionSchema, facetsCharacterOption)
