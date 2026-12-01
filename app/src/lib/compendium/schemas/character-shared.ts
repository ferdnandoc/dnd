import { z } from 'zod'
import { abilitySchema, slugSchema, skillSchema } from './base'

/** One line of starting equipment: an option (A, B...) with items and/or gold. */
export const startingEquipmentSchema = z
  .array(
    z
      .object({
        option: z.string().min(1).max(20),
        items: z.array(z.object({ slug: slugSchema, quantity: z.number().int().min(1).max(1000) }).strict()).max(50),
        gold_gp: z.number().min(0).max(1000000).optional(),
      })
      .strict(),
  )
  .max(10)

/** A tool proficiency: a fixed item, or a choice among items. */
export const toolProficiencySchema = z.union([
  z.object({ slug: slugSchema }).strict(),
  z.object({ choose: z.number().int().min(1).max(10), from: z.array(slugSchema).max(100) }).strict(),
])

export const abilityScoresSchema = z
  .object({
    str: z.number().int().min(1).max(30).optional(),
    dex: z.number().int().min(1).max(30).optional(),
    con: z.number().int().min(1).max(30).optional(),
    int: z.number().int().min(1).max(30).optional(),
    wis: z.number().int().min(1).max(30).optional(),
    cha: z.number().int().min(1).max(30).optional(),
  })
  .strict()

export { abilitySchema, skillSchema }

/** Optional free-form block. Anything without a field of its own goes here. */
export const extraSchema = z.record(z.string(), z.unknown())
