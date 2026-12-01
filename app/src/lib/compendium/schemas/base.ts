import { z } from 'zod'
import { CREATURE_SIZES } from '@/lib/compendium'
import { SKILLS } from '@/lib/dnd'
import { isCompendiumKind } from '../kinds'

export const slugSchema = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+([_-][a-z0-9]+)*$/, 'Invalid slug')

export const nameSchema = z.string().trim().min(1).max(120)

export const editionSchema = z.enum(['2024', '2014'])

export const tagSchema = z.string().regex(/^[a-z0-9-]{1,40}$/, 'Invalid tag')

export const diceSchema = z.string().regex(/^\d{1,3}d\d{1,3}([+-]\d{1,3})?$/, 'Invalid dice')

export const abilitySchema = z.enum(['str', 'dex', 'con', 'int', 'wis', 'cha'])

export const skillSchema = z.enum(SKILLS.map((s) => s.key) as [string, ...string[]])

export const creatureSizeSchema = z.enum(CREATURE_SIZES as [string, ...string[]])

export const damageSchema = z.object({ dice: diceSchema, type: z.string().regex(/^[a-z]+$/) }).strict()

export const relationSchema = z
  .object({
    type: z.enum(['edition-variant', 'grants', 'requires', 'see-also', 'item', 'stat-block']),
    kind: z.string().refine(isCompendiumKind, 'Unknown kind'),
    slug: slugSchema,
  })
  .strict()

export const effectSchema = z
  .object({
    type: z.enum([
      'sense',
      'sense-bonus',
      'speed',
      'resistance',
      'immunity',
      'proficiency',
      'language',
      'ability-increase',
      'ac',
      'hp-per-level',
      'spell-granted',
      'resource',
      'note',
    ]),
  })
  .passthrough()

export const choiceSchema = z
  .object({
    id: z.string().min(1).max(80),
    type: z.enum([
      'skill',
      'tool',
      'language',
      'feat',
      'asi-or-feat',
      'subclass',
      'weapon-mastery',
      'spell',
      'cantrip',
      'expertise',
      'class-option',
      'ability',
      'equipment',
      'other',
    ]),
    count: z.number().int().min(1).max(100),
    from: z.array(z.string()).max(200).optional(),
    filter: z
      .object({
        kind: z.string().refine(isCompendiumKind, 'Unknown kind'),
        subtype: z.string().optional(),
        tags: z.array(tagSchema).max(20).optional(),
      })
      .strict()
      .optional(),
    label: z.string().max(200).optional(),
  })
  .strict()

export const featureSchema = z
  .object({
    key: slugSchema,
    name: nameSchema,
    level: z.number().int().min(1).max(20).optional(),
    desc: z.string().max(20000),
    uses: z
      .object({
        count: z.number().int().min(0).optional(),
        formula: z.string().max(200).optional(),
        recharge: z.enum(['turn', 'short', 'long', 'dawn']).optional(),
      })
      .strict()
      .optional(),
    choices: z.array(choiceSchema).max(50).optional(),
    effects: z.array(effectSchema).max(50).optional(),
  })
  .strict()

export const entryCommonShape = {
  slug: slugSchema.optional(),
  name: nameSchema,
  name_pt: z.string().trim().min(1).max(120).nullable().optional(),
  edition: editionSchema.optional(),
  source: z.string().max(200).optional(),
  summary: z.string().max(500).optional(),
  tags: z.array(tagSchema).max(20).optional(),
  relations: z.array(relationSchema).max(100).optional(),
  schema_version: z.number().int().min(1).optional(),
  category: z.string().optional(),
  kind: z.string().optional(),
  data: z.record(z.string(), z.unknown()).optional(),
}

export const markdownSchema = z.string().max(100000)

export function formatZodIssues(error: z.ZodError): string[] {
  return error.issues.map((i) => `${i.path.length ? i.path.join('.') : '(root)'}: ${i.message}`)
}
