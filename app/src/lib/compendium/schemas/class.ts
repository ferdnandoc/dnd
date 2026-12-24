import { z } from 'zod'
import { registerKind, type FacetColumns } from '../registry'
import {
  abilitySchema,
  choiceSchema,
  entryCommonShape,
  featureSchema,
  markdownSchema,
  skillSchema,
  slugSchema,
} from './base'
import { extraSchema, startingEquipmentSchema, toolProficiencySchema } from './character-shared'

const slotArray = z.array(z.number().int().min(0).max(30)).length(20)

const spellcastingSchema = z
  .object({
    ability: abilitySchema,
    kind: z.enum(['prepared', 'known', 'pact']).optional(),
    spell_list: z.string().max(80).optional(),
    focus: z.string().max(200).optional(),
    ritual_casting: z.boolean().optional(),
    cantrips_known: slotArray.optional(),
    prepared_spells: slotArray.optional(),
    slots: z
      .object({
        '1': slotArray.optional(),
        '2': slotArray.optional(),
        '3': slotArray.optional(),
        '4': slotArray.optional(),
        '5': slotArray.optional(),
        '6': slotArray.optional(),
        '7': slotArray.optional(),
        '8': slotArray.optional(),
        '9': slotArray.optional(),
      })
      .strict()
      .optional(),
    pact_slots: slotArray.optional(),
    pact_slot_level: slotArray.optional(),
  })
  .strict()

const progressionRowSchema = z
  .object({
    level: z.number().int().min(1).max(20),
    proficiency_bonus: z.number().int().min(2).max(6),
    features: z.array(slugSchema).max(50),
    columns: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
    choices: z.array(choiceSchema).max(50).optional(),
  })
  .strict()

export const classSchema = z
  .object({
    ...entryCommonShape,
    hit_die: z.union([z.literal(6), z.literal(8), z.literal(10), z.literal(12)]),
    primary_abilities: z.array(abilitySchema).min(1).max(2),
    saving_throw_proficiencies: z.array(abilitySchema).length(2),
    skill_choices: z
      .object({ count: z.number().int().min(0).max(18), from: z.array(skillSchema).max(18) })
      .strict(),
    armor_proficiencies: z.array(z.string().min(1).max(120)).max(30),
    weapon_proficiencies: z.array(z.string().min(1).max(120)).max(30),
    starting_equipment: startingEquipmentSchema,
    subclass_level: z.number().int().min(1).max(20),
    progression: z.array(progressionRowSchema).length(20),
    features: z.array(featureSchema).max(300),
    tool_proficiencies: z.array(toolProficiencySchema).max(20).optional(),
    spellcasting: spellcastingSchema.nullable().optional(),
    multiclass: z
      .object({
        prerequisites: z.partialRecord(abilitySchema, z.number().int().min(1).max(30)).optional(),
        proficiencies_gained: z.record(z.string(), z.unknown()).optional(),
      })
      .strict()
      .optional(),
    subclass_slugs: z.array(slugSchema).max(50).optional(),
    columns_labels: z.record(z.string(), z.string().max(80)).optional(),
    description: markdownSchema.optional(),
    extra: extraSchema.optional(),
  })
  .strict()
  .superRefine((c, ctx) => {
    c.progression.forEach((row, i) => {
      if (row.level !== i + 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['progression', i, 'level'],
          message: `Expected level ${i + 1}`,
        })
      }
      const expected = 2 + Math.floor((i + 1 - 1) / 4)
      if (row.proficiency_bonus !== expected) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['progression', i, 'proficiency_bonus'],
          message: `Expected proficiency bonus ${expected} at level ${i + 1}`,
        })
      }
    })
    const keys = new Set(c.features.map((f) => f.key))
    c.progression.forEach((row, i) => {
      row.features.forEach((key, j) => {
        if (!keys.has(key)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['progression', i, 'features', j],
            message: `Feature "${key}" is not in features`,
          })
        }
      })
    })
    if (new Set(c.saving_throw_proficiencies).size !== 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['saving_throw_proficiencies'],
        message: 'Two different abilities are required',
      })
    }
  })

export type ClassRecord = z.infer<typeof classSchema>

export function facetsClass(_r: Record<string, unknown>): FacetColumns {
  return { subtype: null, parent_slug: null, level: null, rarity: null }
}

registerKind('class', classSchema, facetsClass)
