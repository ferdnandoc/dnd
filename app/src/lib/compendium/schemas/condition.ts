import { z } from 'zod'
import { registerKind, type FacetColumns } from '../registry'
import { effectSchema, entryCommonShape, markdownSchema } from './base'
import { extraSchema } from './character-shared'

export const CONDITION_KINDS = ['condition', 'status'] as const

export const conditionSchema = z
  .object({
    ...entryCommonShape,
    condition_key: z.string().regex(/^[a-z]+(-[a-z]+)*$/, 'Invalid condition key').max(40),
    rules_md: markdownSchema,
    condition_kind: z.enum(CONDITION_KINDS).optional(),
    levels: z
      .array(z.object({ level: z.number().int().min(1).max(10), effect: z.string().min(1).max(2000) }).strict())
      .min(1)
      .max(10)
      .optional(),
    effects: z.array(effectSchema).max(50).optional(),
    ends_md: markdownSchema.optional(),
    icon: z.string().regex(/^[a-z0-9-]{1,40}$/, 'Invalid icon name').optional(),
    description: markdownSchema.optional(),
    extra: extraSchema.optional(),
  })
  .strict()
  .superRefine((c, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message })
    // The key is the slug; a pack prefix (`bk_blinded`) and the 2014 suffix (`blinded-2014`) are allowed.
    if (c.slug !== undefined) {
      const ok = new RegExp(`^([a-z0-9]+_)?${c.condition_key}(-2014)?$`).test(c.slug)
      if (!ok) issue('condition_key', 'Must match the slug')
    }
    if (c.levels !== undefined) {
      if (c.condition_key !== 'exhaustion') issue('levels', 'Only exhaustion has levels')
      const seen = c.levels.map((l) => l.level)
      if (new Set(seen).size !== seen.length) issue('levels', 'Levels must not repeat')
    }
  })

export type ConditionRecord = z.infer<typeof conditionSchema>

export function facetsCondition(r: Record<string, unknown>): FacetColumns {
  return {
    subtype: typeof r.condition_kind === 'string' ? r.condition_kind : 'condition',
    parent_slug: null,
    level: null,
    rarity: null,
  }
}

registerKind('condition', conditionSchema, facetsCondition)
