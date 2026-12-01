import { z } from 'zod'
import { entryCommonShape } from './base'

const nullableText = z.string().nullable().optional()

export const spellSchema = z
  .object({
    ...entryCommonShape,
    level: z.number().int().min(0).max(9).optional(),
    school: nullableText,
    casting_time: nullableText,
    range_text: nullableText,
    ritual: z.boolean().optional(),
    verbal: z.boolean().optional(),
    somatic: z.boolean().optional(),
    material: z.boolean().optional(),
    material_note: nullableText,
    concentration: z.boolean().optional(),
    duration: nullableText,
    classes: z.array(z.string()).optional(),
    damage_types: z.array(z.string()).optional(),
    description: z.string().max(100000).nullable().optional(),
    higher_levels: nullableText,
  })
  .strict()
  .superRefine((s, ctx) => {
    if (s.material_note && !s.material) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['material_note'],
        message: 'Only allowed when material is true',
      })
    }
  })

export type SpellRecord = z.infer<typeof spellSchema>
