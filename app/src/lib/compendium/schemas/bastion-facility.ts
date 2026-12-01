import { z } from 'zod'
import { registerKind, type FacetColumns } from '../registry'
import { entryCommonShape, featureSchema, markdownSchema } from './base'
import { extraSchema } from './character-shared'

export const FACILITY_KINDS = ['basic', 'special'] as const
export const FACILITY_SPACES = ['cramped', 'roomy', 'vast'] as const
export const BASTION_ORDERS = ['craft', 'empower', 'harvest', 'maintain', 'recruit', 'research', 'trade'] as const
export const SPECIAL_LEVELS = [5, 9, 13, 17] as const

export const bastionFacilitySchema = z
  .object({
    ...entryCommonShape,
    facility_kind: z.enum(FACILITY_KINDS),
    level: z.number().int().refine((n) => n === 0 || (SPECIAL_LEVELS as readonly number[]).includes(n), 'Must be 0, 5, 9, 13 or 17'),
    space: z.enum(FACILITY_SPACES),
    desc_md: markdownSchema,
    prerequisite: z.string().max(500).optional(),
    hirelings: z.number().int().min(0).max(100).optional(),
    orders: z.array(z.enum(BASTION_ORDERS)).max(7).optional(),
    order_options: z
      .array(
        z
          .object({
            order: z.enum(BASTION_ORDERS),
            name: z.string().min(1).max(120),
            desc: z.string().max(5000),
            time_days: z.number().int().min(0).max(10000).optional(),
            cost_gp: z.number().min(0).optional(),
          })
          .strict(),
      )
      .max(50)
      .optional(),
    enlarge: z
      .object({
        to_space: z.enum(FACILITY_SPACES),
        cost_gp: z.number().min(0),
        time_days: z.number().int().min(0).max(10000),
      })
      .strict()
      .optional(),
    benefits: z.array(featureSchema).max(50).optional(),
    description: markdownSchema.optional(),
    extra: extraSchema.optional(),
  })
  .strict()
  .superRefine((f, ctx) => {
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, path, message })
    if (f.facility_kind === 'basic' && f.level !== 0) issue(['level'], 'A basic facility has level 0')
    if (f.facility_kind === 'special' && f.level === 0) issue(['level'], 'A special facility has level 5, 9, 13 or 17')
    if (f.orders && new Set(f.orders).size !== f.orders.length) issue(['orders'], 'Orders must not repeat')
    if (f.orders) {
      f.order_options?.forEach((o, i) => {
        if (!f.orders!.includes(o.order)) issue(['order_options', i, 'order'], `"${o.order}" is not in orders`)
      })
    }
  })

export type BastionFacilityRecord = z.infer<typeof bastionFacilitySchema>

export function facetsBastionFacility(r: Record<string, unknown>): FacetColumns {
  return {
    subtype: typeof r.facility_kind === 'string' ? r.facility_kind : null,
    parent_slug: null,
    level: typeof r.level === 'number' ? r.level : null,
    rarity: null,
  }
}

registerKind('bastion-facility', bastionFacilitySchema, facetsBastionFacility)
