import { z } from 'zod'
import { entryCommonShape } from './base'

// Dice ("1d8") or a flat amount ("1" for a blowgun, "0" for a net).
const weaponDamageSchema = z.string().regex(/^(\d{1,3}d\d{1,3}([+-]\d{1,3})?|\d{1,3})$/, 'Invalid dice')

const weaponDetailSchema = z
  .object({
    damage_dice: weaponDamageSchema.nullable().optional(),
    damage_type: z.string().nullable().optional(),
    properties: z.array(z.string()).optional(),
    is_simple: z.boolean().optional(),
    is_martial: z.boolean().optional(),
    mastery: z.string().nullable().optional(),
    range: z.string().nullable().optional(),
  })
  .strict()

const armorDetailSchema = z
  .object({
    category: z.enum(['light', 'medium', 'heavy']).optional(),
    ac_base: z.number().int().min(0).max(50).optional(),
    ac_display: z.string().optional(),
    ac_add_dexmod: z.boolean().optional(),
    ac_cap_dexmod: z.number().int().min(0).nullable().optional(),
    grants_stealth_disadvantage: z.boolean().optional(),
    strength_score_required: z.number().int().min(0).max(30).nullable().optional(),
  })
  .strict()

export const itemSchema = z
  .object({
    ...entryCommonShape,
    category: z.string().max(60).nullable().optional(),
    rarity: z.enum(['common', 'uncommon', 'rare', 'very-rare', 'legendary', 'artifact']).nullable().optional(),
    cost_gp: z.number().min(0).nullable().optional(),
    weight_lb: z.number().min(0).nullable().optional(),
    requires_attunement: z.boolean().optional(),
    description: z.string().max(100000).nullable().optional(),
    weapon_detail: weaponDetailSchema.nullable().optional(),
    armor_detail: armorDetailSchema.nullable().optional(),
  })
  .strict()

export type ItemRecord = z.infer<typeof itemSchema>
