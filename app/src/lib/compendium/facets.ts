import { CREATURE_SIZES } from '@/lib/compendium'
import { EDITION_LABEL, EDITIONS, RULESET_LABEL, RULESETS, rulesetOf, type CompendiumKind, type Ruleset } from './kinds'

type Option = { value: string; label: string }

export type FacetDef =
  | {
      key: string
      label: string
      kind: 'enum'
      column?: string
      dataPath?: string
      array?: boolean
      /** With `dataPath`: the value in `data` is a single string, not a list. */
      scalar?: boolean
      /** The option values are numbers in the database (level, ...). */
      numeric?: boolean
      options: Option[]
    }
  | { key: string; label: string; kind: 'range'; column: string; min: number; max: number; step: number }
  | { key: string; label: string; kind: 'bool'; column?: string; dataPath?: string }

export type FacetValue = string | boolean | [number, number]

export type Filter =
  | { op: 'eq'; column: string; value: string | number | boolean }
  | { op: 'contains'; column: string; value: unknown }
  | { op: 'in'; column: string; value: string[] }
  | { op: 'gte' | 'lte'; column: string; value: number }

function title(v: string): string {
  const s = v.replace(/[-_]/g, ' ')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function opts(values: readonly string[]): Option[] {
  return values.map((v) => ({ value: v, label: title(v) }))
}

function levels(from: number, to: number): Option[] {
  const out: Option[] = []
  for (let i = from; i <= to; i++) out.push({ value: String(i), label: i === 0 ? 'Cantrip' : String(i) })
  return out
}

const RARITIES = ['common', 'uncommon', 'rare', 'very-rare', 'legendary', 'artifact'] as const

/** Classes of the 5.5e core book plus Artificer; slugs as stored in `class_slugs` and `parent_slug`. */
export const CLASS_SLUGS = [
  'barbarian',
  'bard',
  'cleric',
  'druid',
  'fighter',
  'monk',
  'paladin',
  'ranger',
  'rogue',
  'sorcerer',
  'warlock',
  'wizard',
  'artificer',
] as const

const SPELL_CLASS_NAMES = ['Bard', 'Cleric', 'Druid', 'Paladin', 'Ranger', 'Sorcerer', 'Warlock', 'Wizard']

const rarity = (): FacetDef => ({
  key: 'rarity',
  label: 'Rarity',
  kind: 'enum',
  column: 'rarity',
  options: opts(RARITIES),
})

const subtype = (label: string, values: readonly string[], key = 'subtype'): FacetDef => ({
  key,
  label,
  kind: 'enum',
  column: 'subtype',
  options: opts(values),
})

const minLevel = (label: string, min: number, max: number): FacetDef => ({
  key: 'level',
  label,
  kind: 'range',
  column: 'level',
  min,
  max,
  step: 1,
})

const classSlugOptions = opts(CLASS_SLUGS)

/** Facet on a single string stored in `data` (not a list). */
const dataScalar = (key: string, label: string, values: readonly string[], dataPath = key): FacetDef => ({
  key,
  label,
  kind: 'enum',
  dataPath,
  scalar: true,
  options: opts(values),
})

/** Facets every kind has. The `pack` options are filled by the screen from the packs it can read. */
export const COMMON_FACETS: FacetDef[] = [
  // Derived from the pack (license and edition): see rulesetOf. It filters by the ids of the packs of that group.
  { key: 'ruleset', label: 'Ruleset', kind: 'enum', column: 'pack_id', options: RULESETS.map((r) => ({ value: r, label: RULESET_LABEL[r] })) },
  { key: 'edition', label: 'Edition', kind: 'enum', column: 'edition', options: EDITIONS.map((e) => ({ value: e, label: EDITION_LABEL[e] })) },
  { key: 'pack', label: 'Pack', kind: 'enum', column: 'pack_id', options: [] },
]

export const FACETS: Record<CompendiumKind, FacetDef[]> = {
  monster: [
    { key: 'cr', label: 'Challenge rating', kind: 'range', column: 'challenge_rating_decimal', min: 0, max: 30, step: 1 },
    {
      key: 'type',
      label: 'Creature type',
      kind: 'enum',
      column: 'creature_type',
      options: opts([
        'aberration',
        'beast',
        'celestial',
        'construct',
        'dragon',
        'elemental',
        'fey',
        'fiend',
        'giant',
        'humanoid',
        'monstrosity',
        'ooze',
        'plant',
        'undead',
      ]),
    },
    { key: 'size', label: 'Size', kind: 'enum', column: 'size', options: opts(CREATURE_SIZES) },
  ],
  spell: [
    { key: 'level', label: 'Level', kind: 'enum', column: 'level', numeric: true, options: levels(0, 9) },
    {
      key: 'school',
      label: 'School',
      kind: 'enum',
      column: 'school',
      options: opts([
        'abjuration',
        'conjuration',
        'divination',
        'enchantment',
        'evocation',
        'illusion',
        'necromancy',
        'transmutation',
      ]),
    },
    {
      key: 'class',
      label: 'Class',
      kind: 'enum',
      column: 'classes',
      array: true,
      options: SPELL_CLASS_NAMES.map((c) => ({ value: c, label: c })),
    },
    { key: 'ritual', label: 'Ritual', kind: 'bool', column: 'ritual' },
    { key: 'concentration', label: 'Concentration', kind: 'bool', column: 'concentration' },
  ],
  item: [
    {
      key: 'category',
      label: 'Category',
      kind: 'enum',
      column: 'category',
      options: opts([
        'weapon',
        'armor',
        'shield',
        'adventuring-gear',
        'ammunition',
        'equipment-pack',
        'tools',
        'spellcasting-focus',
        'trade-good',
        'mount',
        'land-vehicle',
        'waterborne-vehicle',
        'poison',
        'potion',
        'ring',
        'rod',
        'scroll',
        'staff',
        'wand',
        'wondrous-item',
      ]),
    },
    rarity(),
    { key: 'attunement', label: 'Requires attunement', kind: 'bool', column: 'requires_attunement' },
  ],
  class: [],
  subclass: [{ key: 'class', label: 'Class', kind: 'enum', column: 'parent_slug', options: classSlugOptions }],
  background: [],
  species: [],
  feat: [
    subtype('Category', ['origin', 'general', 'fighting-style', 'epic-boon'], 'category'),
    minLevel('Minimum level', 1, 20),
  ],
  'character-option': [
    subtype('Kind', ['lineage', 'origin', 'ability-generation', 'background-rule', 'starting-option', 'other']),
  ],
  'class-option': [
    subtype('Option type', [
      'eldritch-invocation',
      'metamagic',
      'maneuver',
      'fighting-style',
      'infusion',
      'rune',
      'arcane-shot',
      'pact-boon',
      'other',
    ]),
    { key: 'class', label: 'Class', kind: 'enum', dataPath: 'class_slugs', options: classSlugOptions },
    minLevel('Minimum level', 1, 20),
  ],
  language: [subtype('Rarity', ['standard', 'rare', 'secret'])],
  condition: [subtype('Kind', ['condition', 'status'])],
  disease: [subtype('Kind', ['disease', 'contagion', 'curse', 'madness'])],
  action: [
    subtype('Action time', ['action', 'bonus-action', 'reaction', 'free', 'none']),
    { key: 'combat_only', label: 'Combat only', kind: 'bool', dataPath: 'combat_only' },
  ],
  object: [subtype('Kind', ['object', 'siege-equipment', 'furniture', 'structure'])],
  trap: [
    subtype('Severity', ['nuisance', 'setback', 'dangerous', 'deadly']),
    minLevel('Level', 1, 20),
    dataScalar('nature', 'Nature', ['mechanical', 'magical']),
  ],
  hazard: [
    subtype('Kind', ['environment', 'dungeon', 'planar', 'glossary']),
    dataScalar('interval', 'Interval', ['turn', 'minute', 'hour', 'day']),
  ],
  deity: [dataScalar('rank', 'Rank', ['greater', 'intermediate', 'lesser', 'quasi'])],
  cult: [subtype('Kind', ['religious', 'elemental', 'demonic', 'other'])],
  boon: [subtype('Kind', ['demonic', 'fiendish', 'celestial', 'fey', 'elemental', 'other'])],
  gift: [
    subtype('Kind', ['blessing', 'charm', 'mark-of-prestige', 'training', 'piety', 'epic-boon-2014', 'other']),
    rarity(),
  ],
  deck: [rarity()],
  table: [subtype('Kind', ['random', 'reference'])],
  'item-property': [subtype('Kind', ['property', 'mastery'])],
  vehicle: [subtype('Kind', ['water', 'air', 'land', 'other'])],
  'bastion-facility': [
    subtype('Kind', ['basic', 'special']),
    minLevel('Level', 0, 20),
    dataScalar('space', 'Space', ['cramped', 'roomy', 'vast']),
    {
      key: 'order',
      label: 'Order',
      kind: 'enum',
      dataPath: 'orders',
      options: opts(['craft', 'empower', 'harvest', 'maintain', 'recruit', 'research', 'trade']),
    },
  ],
  psionic: [subtype('Kind', ['discipline', 'talent', 'power'])],
}


function defsOf(kind: CompendiumKind): FacetDef[] {
  return [...COMMON_FACETS, ...(FACETS[kind] ?? [])]
}

function isRange(v: unknown): v is [number, number] {
  return Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && Number.isFinite(n))
}

/**
 * Turns the facet values of the screen into filters. Empty values, unknown keys
 * and values of the wrong shape give no filter. A range that covers the whole
 * scale gives none either, and a range open at one end only gives the other bound.
 */
/** Pack ids grouped by ruleset, for the readable packs. */
export function packsByRuleset(packs: { id: string; license: string; edition: string }[]): Partial<Record<Ruleset, string[]>> {
  const out: Partial<Record<Ruleset, string[]>> = {}
  for (const p of packs) (out[rulesetOf(p)] ??= []).push(p.id)
  return out
}

export type FilterContext = { packsByRuleset?: Partial<Record<Ruleset, string[]>> }

/** `ctx.packsByRuleset` is needed for the `ruleset` facet; without it that facet adds no filter. */
export function facetsToFilters(kind: CompendiumKind, values: Record<string, FacetValue>, ctx: FilterContext = {}): Filter[] {
  const out: Filter[] = []
  for (const def of defsOf(kind)) {
    const v = values[def.key]
    if (v === undefined || v === null) continue

    if (def.kind === 'range') {
      if (!isRange(v)) continue
      const [lo, hi] = v
      if (lo > def.min) out.push({ op: 'gte', column: def.column, value: lo })
      if (hi < def.max) out.push({ op: 'lte', column: def.column, value: hi })
      continue
    }

    if (def.kind === 'bool') {
      if (v !== true) continue
      if (def.dataPath) out.push({ op: 'contains', column: 'data', value: { [def.dataPath]: true } })
      else if (def.column) out.push({ op: 'eq', column: def.column, value: true })
      continue
    }

    // enum
    if (typeof v !== 'string' || v === '') continue
    if (def.key === 'ruleset') {
      if (ctx.packsByRuleset) out.push({ op: 'in', column: 'pack_id', value: ctx.packsByRuleset[v as Ruleset] ?? [] })
      continue
    }
    if (def.dataPath) {
      out.push({ op: 'contains', column: 'data', value: { [def.dataPath]: def.scalar ? v : [v] } })
    } else if (def.column) {
      if (def.array) out.push({ op: 'contains', column: def.column, value: [v] })
      else if (def.numeric) {
        const n = Number(v)
        if (Number.isFinite(n)) out.push({ op: 'eq', column: def.column, value: n })
      } else out.push({ op: 'eq', column: def.column, value: v })
    }
  }
  return out
}
