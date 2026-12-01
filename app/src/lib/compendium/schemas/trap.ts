import { z } from 'zod'
import { registerKind, type FacetColumns } from '../registry'
import { abilitySchema, damageSchema, entryCommonShape, markdownSchema, skillSchema } from './base'
import { extraSchema } from './character-shared'
import { SEVERITIES, SEVERITIES_2014, SEVERITIES_2024, conditionKeySchema, damageListSchema, saveSchema } from './world-shared'

const level = z.number().int().min(1).max(20)
const dc = z.number().int().min(1).max(40)

const scalingBand = z
  .object({
    level_min: level,
    level_max: level,
    dc: dc.optional(),
    attack: z.number().int().min(-10).max(30).optional(),
    damage: z.array(damageSchema).max(20).optional(),
  })
  .strict()

export const trapSchema = z
  .object({
    ...entryCommonShape,
    severity: z.enum(SEVERITIES),
    level_min: level,
    level_max: level,
    trigger: z.string().min(1).max(1000),
    duration: z.string().min(1).max(200),
    effect_md: markdownSchema,
    nature: z.enum(['mechanical', 'magical']).optional(),
    complexity: z.enum(['simple', 'complex']).optional(),
    save: saveSchema.optional(),
    attack: z.object({ bonus: z.number().int().min(-10).max(30) }).strict().optional(),
    damage: damageListSchema.optional(),
    conditions: z.array(conditionKeySchema).max(30).optional(),
    detect: z
      .array(z.object({ action: z.literal('search'), ability: abilitySchema, skill: skillSchema.optional(), dc }).strict())
      .max(10)
      .optional(),
    disarm: z
      .array(
        z
          .object({
            ability: abilitySchema,
            skill: skillSchema.optional(),
            tool: z.string().max(80).optional(),
            dc,
            desc: z.string().max(1000).optional(),
          })
          .strict(),
      )
      .max(10)
      .optional(),
    reset: z.string().max(500).optional(),
    scaling: z.array(scalingBand).max(10).optional(),
    countermeasures_md: markdownSchema.optional(),
    set_the_trap: z
      .object({
        tool: z.string().max(80).optional(),
        ability: abilitySchema,
        skill: skillSchema,
        dc,
        time: z.string().min(1).max(100),
      })
      .strict()
      .optional(),
    initiative: z.string().max(500).optional(),
    active_elements_md: markdownSchema.optional(),
    dynamic_elements_md: markdownSchema.optional(),
    description: markdownSchema.optional(),
    extra: extraSchema.optional(),
  })
  .strict()
  .superRefine((t, ctx) => {
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, path, message })
    if (t.level_min > t.level_max) issue(['level_min'], 'Must not be greater than level_max')
    // Severity names change with the edition; a record without edition follows the 2024 rules.
    const allowed: readonly string[] = t.edition === '2014' ? SEVERITIES_2014 : SEVERITIES_2024
    if (!allowed.includes(t.severity)) {
      issue(['severity'], `Must be one of ${allowed.join(', ')} in a ${t.edition === '2014' ? '2014' : '2024'} trap`)
    }
    const bands = (t.scaling ?? []).map((b, i) => ({ ...b, i }))
    for (const b of bands) if (b.level_min > b.level_max) issue(['scaling', b.i, 'level_min'], 'Must not be greater than level_max')
    const sorted = [...bands].sort((a, b) => a.level_min - b.level_min)
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].level_min <= sorted[i - 1].level_max) issue(['scaling', sorted[i].i], 'Overlaps another band')
    }
  })

export type TrapRecord = z.infer<typeof trapSchema>

export function facetsTrap(r: Record<string, unknown>): FacetColumns {
  return {
    subtype: typeof r.severity === 'string' ? r.severity : null,
    parent_slug: null,
    level: typeof r.level_min === 'number' ? r.level_min : null,
    rarity: null,
  }
}

registerKind('trap', trapSchema, facetsTrap)
