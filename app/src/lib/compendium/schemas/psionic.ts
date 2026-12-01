import { z } from 'zod'
import { registerKind, type FacetColumns } from '../registry'
import { entryCommonShape, featureSchema, markdownSchema, slugSchema } from './base'
import { extraSchema } from './character-shared'

export const PSIONIC_KINDS = ['discipline', 'talent', 'power'] as const

const modeSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    cost: z
      .object({
        resource: z.enum(['psi-points', 'psionic-energy']),
        amount: z.number().int().min(0).max(100),
      })
      .strict(),
    duration: z.string().max(200).optional(),
    concentration: z.boolean().optional(),
    desc: z.string().max(20000),
  })
  .strict()

export const psionicSchema = z
  .object({
    ...entryCommonShape,
    psionic_kind: z.enum(PSIONIC_KINDS),
    benefits: z.array(featureSchema).min(1).max(50).optional(),
    modes: z.array(modeSchema).min(1).max(20).optional(),
    order: z.string().max(60).optional(),
    focus_md: markdownSchema.optional(),
    psi_limit: z.number().int().min(0).max(100).optional(),
    class_slugs: z.array(slugSchema).max(20).optional(),
    prerequisite: z.string().max(500).optional(),
    description: markdownSchema.optional(),
    extra: extraSchema.optional(),
  })
  .strict()
  .superRefine((p, ctx) => {
    if (!p.benefits && !p.modes) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['modes'], message: 'Either benefits or modes is required' })
    }
  })

export type PsionicRecord = z.infer<typeof psionicSchema>

export function facetsPsionic(r: Record<string, unknown>): FacetColumns {
  return {
    subtype: typeof r.psionic_kind === 'string' ? r.psionic_kind : null,
    parent_slug: null,
    level: null,
    rarity: null,
  }
}

registerKind('psionic', psionicSchema, facetsPsionic)
