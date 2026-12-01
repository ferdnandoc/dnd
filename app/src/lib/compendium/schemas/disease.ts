import { z } from 'zod'
import { registerKind, type FacetColumns } from '../registry'
import { entryCommonShape, markdownSchema } from './base'
import { extraSchema } from './character-shared'
import { saveSchema } from './world-shared'

export const DISEASE_KINDS = ['disease', 'contagion', 'curse', 'madness'] as const

const text = z.string().max(2000)

export const diseaseSchema = z
  .object({
    ...entryCommonShape,
    disease_kind: z.enum(DISEASE_KINDS),
    effect_md: markdownSchema,
    transmission: text.optional(),
    incubation: text.optional(),
    save: saveSchema.optional(),
    symptoms_md: markdownSchema.optional(),
    progression: text.optional(),
    recovery: text.optional(),
    cure_md: markdownSchema.optional(),
    immunity_after: text.optional(),
    description: markdownSchema.optional(),
    extra: extraSchema.optional(),
  })
  .strict()

export type DiseaseRecord = z.infer<typeof diseaseSchema>

export function facetsDisease(r: Record<string, unknown>): FacetColumns {
  return {
    subtype: typeof r.disease_kind === 'string' ? r.disease_kind : null,
    parent_slug: null,
    level: null,
    rarity: null,
  }
}

registerKind('disease', diseaseSchema, facetsDisease)
