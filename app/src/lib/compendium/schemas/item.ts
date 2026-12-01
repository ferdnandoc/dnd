import { z } from 'zod'
import { abilitySchema, diceSchema, entryCommonShape, markdownSchema, slugSchema } from './base'

// Dice ("1d8") or a flat amount ("1" for a blowgun, "0" for a net).
const weaponDamageSchema = z.string().regex(/^(\d{1,3}d\d{1,3}([+-]\d{1,3})?|\d{1,3})$/, 'Invalid dice')

const weaponDetailSchema = z
  .object({
    damage_dice: weaponDamageSchema.nullable().optional(),
    damage_type: z.string().nullable().optional(),
    properties: z.array(z.string()).optional(),
    is_simple: z.boolean().optional(),
    is_martial: z.boolean().optional(),
    // Slug of an `item-property` of kind mastery (`cleave`, `topple`, ...).
    mastery: slugSchema.nullable().optional(),
    // Ranged weapons: `{normal, long}` in feet. A plain text range is still accepted for old records.
    range: z
      .union([
        z.string(),
        z.object({ normal: z.number().min(0), long: z.number().min(0).optional() }).strict(),
      ])
      .nullable()
      .optional(),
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

const magicSchema = z
  .object({
    bonus: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
    charges: z
      .object({
        max: z.number().int().min(1).max(1000),
        recharge: z.enum(['dawn', 'dusk', 'short', 'long', 'none']),
        recharge_dice: diceSchema.optional(),
      })
      .strict()
      .optional(),
    attunement_requirement: z.string().max(300).optional(),
    spells: z
      .array(
        z
          .object({
            slug: slugSchema,
            charges: z.number().int().min(0).max(1000).optional(),
            level: z.number().int().min(0).max(9).optional(),
          })
          .strict(),
      )
      .max(50)
      .optional(),
    cursed: z.boolean().optional(),
    sentient: z.boolean().optional(),
    variant_of: slugSchema.optional(),
    consumable: z.boolean().optional(),
  })
  .strict()

const toolSchema = z
  .object({
    ability: abilitySchema.optional(),
    utilize_md: markdownSchema.optional(),
    craft: z.array(slugSchema).max(50).optional(),
  })
  .strict()

/** `data` keeps accepting any key; `magic` and `tool` are checked when present. */
export const itemDataSchema = z
  .object({ magic: magicSchema.optional(), tool: toolSchema.optional() })
  .passthrough()

/** Categories that can carry a rarity: the magical ones, weapons, armor, and gear that has magic versions. */
export const RARITY_CATEGORIES = [
  'wondrous-item',
  'potion',
  'ring',
  'rod',
  'scroll',
  'staff',
  'wand',
  'weapon',
  'armor',
  'shield',
  'tools',
  'spellcasting-focus',
  'ammunition',
] as const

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
    data: itemDataSchema.optional(),
  })
  .strict()
  .superRefine((i, ctx) => {
    if (i.rarity && !(RARITY_CATEGORIES as readonly string[]).includes(i.category ?? '')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['category'],
        message: `A rarity needs a magical category, weapon or armor (${RARITY_CATEGORIES.join(', ')})`,
      })
    }
  })

export type ItemRecord = z.infer<typeof itemSchema>
