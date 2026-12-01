import { z } from 'zod'
import { registerKind, type FacetColumns } from '../registry'
import { abilitySchema, entryCommonShape, markdownSchema, skillSchema } from './base'
import { extraSchema } from './character-shared'
import { conditionKeySchema } from './world-shared'

export const ACTION_TIMES = ['action', 'bonus-action', 'reaction', 'free', 'none'] as const

/** A general game action (Dash, Hide). Not to be confused with `actionSchema` of monster attacks. */
export const actionEntrySchema = z
  .object({
    ...entryCommonShape,
    action_time: z.enum(ACTION_TIMES),
    rules_md: markdownSchema,
    check: z
      .object({ ability: abilitySchema, skill: skillSchema.optional(), dc: z.number().int().min(1).max(40).optional() })
      .strict()
      .optional(),
    related_conditions: z.array(conditionKeySchema).max(30).optional(),
    combat_only: z.boolean().optional(),
    description: markdownSchema.optional(),
    extra: extraSchema.optional(),
  })
  .strict()

export type ActionEntryRecord = z.infer<typeof actionEntrySchema>

export function facetsAction(r: Record<string, unknown>): FacetColumns {
  return {
    subtype: typeof r.action_time === 'string' ? r.action_time : null,
    parent_slug: null,
    level: null,
    rarity: null,
  }
}

registerKind('action', actionEntrySchema, facetsAction)
