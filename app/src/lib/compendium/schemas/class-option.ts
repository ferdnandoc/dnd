import { z } from 'zod'
import { registerKind, type FacetColumns } from '../registry'
import { entryCommonShape, featureSchema, markdownSchema, slugSchema } from './base'
import { extraSchema } from './character-shared'

export const CLASS_OPTION_KINDS = [
  'eldritch-invocation',
  'metamagic',
  'maneuver',
  'fighting-style',
  'infusion',
  'rune',
  'arcane-shot',
  'pact-boon',
  'other',
] as const

const level = z.number().int().min(1).max(20)

export const classOptionSchema = z
  .object({
    ...entryCommonShape,
    option_kind: z.enum(CLASS_OPTION_KINDS),
    class_slugs: z.array(slugSchema).min(1).max(20),
    benefits: z.array(featureSchema).min(1).max(50),
    subclass_slugs: z.array(slugSchema).max(50).optional(),
    prerequisite: z.string().max(500).nullable().optional(),
    prerequisite_rule: z
      .object({
        level: level.optional(),
        class_level: level.optional(),
        feature: z.string().max(200).optional(),
        spell: slugSchema.optional(),
        pact: z.string().max(200).optional(),
      })
      .strict()
      .nullable()
      .optional(),
    repeatable: z.boolean().optional(),
    cost: z
      .object({
        resource: z.enum(['sorcery-points', 'superiority-dice', 'focus-points', 'psionic-energy', 'other']),
        amount: z.number().int().min(0).max(100),
      })
      .strict()
      .optional(),
    description: markdownSchema.optional(),
    extra: extraSchema.optional(),
  })
  .strict()

export type ClassOptionRecord = z.infer<typeof classOptionSchema>

export function facetsClassOption(r: Record<string, unknown>): FacetColumns {
  const rule = r.prerequisite_rule as { level?: number; class_level?: number } | null | undefined
  const lvl = rule?.level ?? rule?.class_level
  return {
    subtype: typeof r.option_kind === 'string' ? r.option_kind : null,
    parent_slug: null,
    level: typeof lvl === 'number' ? lvl : null,
    rarity: null,
  }
}

registerKind('class-option', classOptionSchema, facetsClassOption)
