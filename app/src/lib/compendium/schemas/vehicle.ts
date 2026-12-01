import { z } from 'zod'
import { registerKind, type FacetColumns } from '../registry'
import { entryCommonShape, markdownSchema, slugSchema } from './base'
import { extraSchema } from './character-shared'
import { actionSchema } from './monster'
import { DEFAULT_IMMUNITIES, hitPointsSchema, wordListSchema } from './world-shared'

export const VEHICLE_KINDS = ['water', 'air', 'land', 'other'] as const

const feet = z.number().min(0).max(100000)

const speedSchema = z
  .object({ mph: z.number().min(0).max(1000).optional(), walk_ft: feet.optional(), fly_ft: feet.optional(), swim_ft: feet.optional() })
  .strict()

const componentSchema = z
  .object({
    name: z.string().min(1).max(120),
    count: z.number().int().min(1).max(1000).optional(),
    armor_class: z.number().int().min(0).max(50),
    hit_points: hitPointsSchema,
    damage_threshold: z.number().int().min(0).max(1000).optional(),
    speed: z.string().max(100).optional(),
    actions: z.array(actionSchema).max(50).optional(),
  })
  .strict()

export const vehicleSchema = z
  .object({
    ...entryCommonShape,
    vehicle_kind: z.enum(VEHICLE_KINDS),
    speed: speedSchema.refine((s) => Object.keys(s).length > 0, 'At least one speed is required'),
    armor_class: z.number().int().min(0).max(50),
    hit_points: hitPointsSchema,
    crew: z.number().int().min(0).max(100000),
    passengers: z.number().int().min(0).max(100000),
    cargo_tons: z.number().min(0).max(100000),
    damage_threshold: z.number().int().min(0).max(1000).optional(),
    dimensions: z.object({ length_ft: feet, width_ft: feet }).strict().optional(),
    token_size: z
      .union([z.enum(['large', 'huge', 'gargantuan']), z.object({ cells: z.number().int().min(1).max(20) }).strict()])
      .optional(),
    damage_immunities: wordListSchema.default(DEFAULT_IMMUNITIES),
    condition_immunities: wordListSchema.optional(),
    travel_pace: z.number().min(0).max(100000).optional(),
    components: z.array(componentSchema).max(50).optional(),
    actions: z.array(actionSchema).max(100).optional(),
    item_slug: slugSchema.optional(),
    cost_gp: z.number().min(0).optional(),
    description: markdownSchema.optional(),
    extra: extraSchema.optional(),
  })
  .strict()

export type VehicleRecord = z.infer<typeof vehicleSchema>

export function facetsVehicle(r: Record<string, unknown>): FacetColumns {
  return {
    subtype: typeof r.vehicle_kind === 'string' ? r.vehicle_kind : null,
    parent_slug: null,
    level: null,
    rarity: null,
  }
}

registerKind('vehicle', vehicleSchema, facetsVehicle)
