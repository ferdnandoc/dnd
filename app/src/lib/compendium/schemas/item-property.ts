import { z } from 'zod'
import { registerKind, type FacetColumns } from '../registry'
import { entryCommonShape, markdownSchema } from './base'
import { extraSchema } from './character-shared'

export const PROPERTY_KINDS = ['property', 'mastery'] as const

/** Support entry: a weapon property or a weapon mastery. `weapon_detail.mastery` of an item points to its slug. */
export const itemPropertySchema = z
  .object({
    ...entryCommonShape,
    property_kind: z.enum(PROPERTY_KINDS),
    rules_md: markdownSchema,
    description: markdownSchema.optional(),
    extra: extraSchema.optional(),
  })
  .strict()

export type ItemPropertyRecord = z.infer<typeof itemPropertySchema>

export function facetsItemProperty(r: Record<string, unknown>): FacetColumns {
  return {
    subtype: typeof r.property_kind === 'string' ? r.property_kind : null,
    parent_slug: null,
    level: null,
    rarity: null,
  }
}

registerKind('item-property', itemPropertySchema, facetsItemProperty)
