import { z } from 'zod'
import { registerKind, type FacetColumns } from '../registry'
import { abilitySchema, entryCommonShape, markdownSchema, skillSchema, slugSchema } from './base'
import { extraSchema, startingEquipmentSchema, toolProficiencySchema } from './character-shared'

export const backgroundSchema = z
  .object({
    ...entryCommonShape,
    skill_proficiencies: z.array(skillSchema).max(6),
    ability_score_options: z.array(abilitySchema).max(6).optional(),
    origin_feat_slug: slugSchema.optional(),
    tool_proficiency: toolProficiencySchema.optional(),
    tool_proficiencies: z.array(toolProficiencySchema).max(10).optional(),
    starting_equipment: startingEquipmentSchema.optional(),
    ability_score_rule: z.string().max(300).optional(),
    feature: z
      .object({ name: z.string().trim().min(1).max(120), desc: z.string().max(20000) })
      .strict()
      .optional(),
    languages: z.object({ choose: z.number().int().min(1).max(10) }).strict().optional(),
    personality_tables: z.array(slugSchema).max(10).optional(),
    description: markdownSchema.optional(),
    extra: extraSchema.optional(),
  })
  .strict()
  .superRefine((b, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message })
    if (b.edition === '2014') {
      if (!b.feature) issue('feature', 'Required in a 2014 background')
      return
    }
    // 2024 rules (also when the record has no edition of its own).
    if (!b.ability_score_options || b.ability_score_options.length !== 3 || new Set(b.ability_score_options).size !== 3) {
      issue('ability_score_options', 'Three different abilities are required')
    }
    if (!b.origin_feat_slug) issue('origin_feat_slug', 'Required in a 2024 background')
    if (b.skill_proficiencies.length !== 2 || new Set(b.skill_proficiencies).size !== 2) {
      issue('skill_proficiencies', 'Two different skills are required')
    }
  })

export type BackgroundRecord = z.infer<typeof backgroundSchema>

export function facetsBackground(_r: Record<string, unknown>): FacetColumns {
  return { subtype: null, parent_slug: null, level: null, rarity: null }
}

registerKind('background', backgroundSchema, facetsBackground)
