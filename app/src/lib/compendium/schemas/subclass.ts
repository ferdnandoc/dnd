import { z } from 'zod'
import { registerKind, type FacetColumns } from '../registry'
import { choiceSchema, entryCommonShape, featureSchema, markdownSchema, slugSchema } from './base'
import { extraSchema } from './character-shared'

export const subclassSchema = z
  .object({
    ...entryCommonShape,
    class_slug: slugSchema,
    features: z.array(featureSchema).min(1).max(100),
    granted_spells: z
      .array(
        z
          .object({
            level: z.number().int().min(1).max(20),
            spell_slugs: z.array(slugSchema).min(1).max(20),
          })
          .strict(),
      )
      .max(20)
      .optional(),
    choices: z.array(choiceSchema).max(50).optional(),
    description: markdownSchema.optional(),
    extra: extraSchema.optional(),
  })
  .strict()
  .superRefine((s, ctx) => {
    s.features.forEach((f, i) => {
      if (f.level === undefined) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['features', i, 'level'], message: 'Required in a subclass' })
      }
    })
  })

export type SubclassRecord = z.infer<typeof subclassSchema>

export function facetsSubclass(r: Record<string, unknown>): FacetColumns {
  return {
    subtype: null,
    parent_slug: typeof r.class_slug === 'string' ? r.class_slug : null,
    level: null,
    rarity: null,
  }
}

registerKind('subclass', subclassSchema, facetsSubclass)
