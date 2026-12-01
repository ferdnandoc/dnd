import { z } from 'zod'
import { registerKind, type FacetColumns } from '../registry'
import { entryCommonShape, markdownSchema } from './base'
import { extraSchema } from './character-shared'

export const LANGUAGE_RARITIES = ['standard', 'rare', 'secret'] as const

export const languageSchema = z
  .object({
    ...entryCommonShape,
    language_rarity: z.enum(LANGUAGE_RARITIES),
    typical_speakers: z.string().max(500),
    script: z.string().max(120).nullable().optional(),
    origin: z.string().max(300).nullable().optional(),
    dialects: z.array(z.string().min(1).max(80)).max(20).optional(),
    sign_language: z.boolean().optional(),
    description: markdownSchema.optional(),
    extra: extraSchema.optional(),
  })
  .strict()

export type LanguageRecord = z.infer<typeof languageSchema>

export function facetsLanguage(r: Record<string, unknown>): FacetColumns {
  return {
    subtype: typeof r.language_rarity === 'string' ? r.language_rarity : null,
    parent_slug: null,
    level: null,
    rarity: null,
  }
}

registerKind('language', languageSchema, facetsLanguage)
