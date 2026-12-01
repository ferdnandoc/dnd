import { z } from 'zod'
import { abilitySchema, damageSchema, diceSchema, skillSchema, slugSchema } from './base'

/** A saving throw: ability and difficulty class. */
export const saveSchema = z.object({ ability: abilitySchema, dc: z.number().int().min(1).max(40) }).strict()

/** Condition keys (`blinded`, `exhaustion`), the same keys as `ConditionKey` in `combat.ts`. */
export const conditionKeySchema = z.string().regex(/^[a-z]+(-[a-z]+)*$/, 'Invalid condition key').max(40)

export const damageListSchema = z.array(damageSchema).max(20)

export const SEVERITIES_2024 = ['nuisance', 'deadly'] as const
export const SEVERITIES_2014 = ['setback', 'dangerous', 'deadly'] as const
export const SEVERITIES = ['nuisance', 'setback', 'dangerous', 'deadly'] as const

export const AREA_SHAPES = ['cone', 'cube', 'cylinder', 'emanation', 'line', 'sphere'] as const

export const RARITIES = ['common', 'uncommon', 'rare', 'very-rare', 'legendary', 'artifact'] as const

export const CREATURE_SIZE_ORDER = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'] as const

export { abilitySchema, skillSchema, slugSchema }

/** Lowercase kebab text for a facet column (`^[a-z0-9-]{1,40}$`): `Forgotten Realms` gives `forgotten-realms`. */
export function normalizeFacet(text: string): string | null {
  const s = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '')
  return s === '' ? null : s
}

/** A fixed number or dice with the average, as in a stat block. */
export const hitPointsSchema = z.union([
  z.number().int().min(0).max(100000),
  z.object({ dice: diceSchema, average: z.number().int().min(0).max(100000) }).strict(),
])

/** Damage types, vulnerabilities and conditions listed as lowercase words. */
export const wordListSchema = z.array(z.string().regex(/^[a-z]+([ -][a-z]+)*$/, 'Use lowercase words').max(60)).max(30)

export const DEFAULT_IMMUNITIES = ['poison', 'psychic']
