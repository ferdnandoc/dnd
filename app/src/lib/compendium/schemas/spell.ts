import { z } from 'zod'
import { abilitySchema, damageSchema, diceSchema, entryCommonShape } from './base'

const nullableText = z.string().nullable().optional()

/**
 * `data` keeps accepting any key, but the structured ones are checked when present:
 * area of effect, saving throw, attack kind, damage and how it scales.
 */
export const spellDataSchema = z
  .object({
    area: z
      .object({
        shape: z.enum(['cone', 'cube', 'cylinder', 'emanation', 'line', 'sphere']),
        size_ft: z.number().min(0).max(100000),
      })
      .strict()
      .optional(),
    save_ability: abilitySchema.optional(),
    attack: z.enum(['melee', 'ranged']).optional(),
    damage: z.array(damageSchema).max(20).optional(),
    scaling: z.object({ kind: z.enum(['cantrip', 'slot']), dice: diceSchema }).strict().optional(),
  })
  .passthrough()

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
    data: spellDataSchema.optional(),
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
