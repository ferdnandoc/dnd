import { z } from 'zod'
import { abilitySchema, creatureSizeSchema, damageSchema, entryCommonShape, skillSchema } from './base'

const nullableText = z.string().nullable().optional()
const score = z.number().int().min(1).max(30).nullable().optional()

/** One trait, action, reaction or legendary action. Also reused by objects and vehicles. */
export const actionSchema = z
  .object({
    name: z.string().min(1).max(200),
    desc: z.string().max(20000),
    kind: z.enum(['attack', 'save', 'other']).optional(),
    attack_type: z.enum(['melee', 'ranged']).optional(),
    attack_bonus: z.number().int().optional(),
    reach_ft: z.number().min(0).optional(),
    range_ft: z
      .object({ normal: z.number().min(0), long: z.number().min(0).optional() })
      .strict()
      .optional(),
    damage: z.array(damageSchema).max(20).optional(),
    save_ability: abilitySchema.optional(),
    save_dc: z.number().int().min(0).max(40).optional(),
    on_success: z.enum(['half', 'none']).optional(),
    recharge: z.string().max(100).optional(),
    uses: z.string().max(100).optional(),
  })
  .strict()

// Feet per movement mode; `hover` is a flag, not a distance.
const speedSchema = z
  .object({
    walk: z.number().min(0).optional(),
    fly: z.number().min(0).optional(),
    swim: z.number().min(0).optional(),
    climb: z.number().min(0).optional(),
    burrow: z.number().min(0).optional(),
    crawl: z.number().min(0).optional(),
    hover: z.boolean().optional(),
  })
  .strict()

const actionList = z.array(actionSchema).max(100).optional()
const textList = z.array(z.string()).optional()

const CR_VALUE: Record<string, number> = { '0': 0, '1/8': 0.125, '1/4': 0.25, '1/2': 0.5 }
function crToNumber(cr: string): number {
  return cr in CR_VALUE ? CR_VALUE[cr] : Number(cr)
}

export const monsterSchema = z
  .object({
    ...entryCommonShape,
    size: creatureSizeSchema.optional(),
    creature_type: nullableText,
    creature_subtype: nullableText,
    alignment: nullableText,
    armor_class: z.number().int().min(0).max(50).nullable().optional(),
    armor_detail: nullableText,
    hit_points: z.number().int().min(0).max(10000).nullable().optional(),
    hit_dice: nullableText,
    speed: speedSchema.optional(),
    str_score: score,
    dex_score: score,
    con_score: score,
    int_score: score,
    wis_score: score,
    cha_score: score,
    saving_throws: z.partialRecord(abilitySchema, z.number().int()).optional(),
    skills: z.partialRecord(skillSchema, z.number().int()).optional(),
    damage_vulnerabilities: textList,
    damage_resistances: textList,
    damage_immunities: textList,
    condition_immunities: textList,
    senses: z.record(z.string(), z.number().min(0)).optional(),
    languages: nullableText,
    challenge_rating: z
      .string()
      .regex(/^(0|1\/8|1\/4|1\/2|[1-9]|[12][0-9]|30)$/, 'Invalid challenge rating')
      .nullable()
      .optional(),
    challenge_rating_decimal: z.number().min(0).max(30).nullable().optional(),
    xp: z.number().int().min(0).nullable().optional(),
    proficiency_bonus: z.number().int().min(0).max(20).nullable().optional(),
    traits: actionList,
    actions: actionList,
    bonus_actions: actionList,
    reactions: actionList,
    legendary_actions: actionList,
    description: z.string().max(100000).nullable().optional(),
  })
  .strict()
  .superRefine((m, ctx) => {
    if (m.challenge_rating != null && m.challenge_rating_decimal != null) {
      if (crToNumber(m.challenge_rating) !== m.challenge_rating_decimal) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['challenge_rating_decimal'],
          message: `Must equal ${crToNumber(m.challenge_rating)} for challenge rating ${m.challenge_rating}`,
        })
      }
    }
    if (m.senses && typeof m.senses.passive_perception !== 'number') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['senses', 'passive_perception'],
        message: 'Required when senses is present',
      })
    }
  })

export type MonsterRecord = z.infer<typeof monsterSchema>
