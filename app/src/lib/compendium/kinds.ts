export const TYPED_KINDS = ['monster', 'spell', 'item'] as const
export const ENTRY_CATEGORIES = [
  'class',
  'subclass',
  'background',
  'species',
  'feat',
  'character-option',
  'class-option',
  'language',
  'condition',
  'disease',
  'action',
  'object',
  'trap',
  'hazard',
  'deity',
  'cult',
  'boon',
  'gift',
  'deck',
  'table',
  'item-property',
  'vehicle',
  'bastion-facility',
  'psionic',
] as const

export type TypedKind = (typeof TYPED_KINDS)[number]
export type EntryCategory = (typeof ENTRY_CATEGORIES)[number]
export type CompendiumKind = TypedKind | EntryCategory

export const KIND_LABEL: Record<CompendiumKind, string> = {
  monster: 'Bestiary',
  spell: 'Spells',
  item: 'Items',
  class: 'Classes',
  subclass: 'Subclasses',
  background: 'Backgrounds',
  species: 'Species',
  feat: 'Feats',
  'character-option': 'Other Character Creation Options',
  'class-option': 'Other Options and Features',
  language: 'Languages',
  condition: 'Conditions',
  disease: 'Diseases',
  action: 'Actions',
  object: 'Objects',
  trap: 'Traps',
  hazard: 'Hazards',
  deity: 'Deities',
  cult: 'Cults',
  boon: 'Supernatural Boons',
  gift: 'Supernatural Gifts & Rewards',
  deck: 'Decks',
  table: 'Tables',
  'item-property': 'Item Properties',
  vehicle: 'Vehicles',
  'bastion-facility': 'Bastions',
  psionic: 'Psionics',
}

export const KIND_GROUP: Record<CompendiumKind, 'character' | 'rules' | 'bestiary' | 'gear' | 'dm'> = {
  monster: 'bestiary',
  spell: 'gear',
  item: 'gear',
  vehicle: 'gear',
  deck: 'gear',
  class: 'character',
  subclass: 'character',
  background: 'character',
  species: 'character',
  feat: 'character',
  'character-option': 'character',
  'class-option': 'character',
  language: 'character',
  condition: 'rules',
  disease: 'rules',
  action: 'rules',
  'item-property': 'rules',
  object: 'dm',
  trap: 'dm',
  hazard: 'dm',
  deity: 'dm',
  cult: 'dm',
  boon: 'dm',
  gift: 'dm',
  table: 'dm',
  'bastion-facility': 'dm',
  psionic: 'dm',
}

export function tableOf(
  kind: CompendiumKind,
): 'compendium_monsters' | 'compendium_spells' | 'compendium_items' | 'compendium_entries' {
  if (kind === 'monster') return 'compendium_monsters'
  if (kind === 'spell') return 'compendium_spells'
  if (kind === 'item') return 'compendium_items'
  return 'compendium_entries'
}

const ALL_KINDS: readonly string[] = [...TYPED_KINDS, ...ENTRY_CATEGORIES]

export function isCompendiumKind(v: unknown): v is CompendiumKind {
  return typeof v === 'string' && ALL_KINDS.includes(v)
}

export const EDITIONS = ['2024', '2014'] as const
export const PACK_VISIBILITIES = ['public', 'dms', 'campaigns', 'private'] as const
export const PACK_LICENSES = ['cc-by-4.0', 'own', 'personal-copy', 'other'] as const
export type Edition = (typeof EDITIONS)[number]
export type PackVisibility = (typeof PACK_VISIBILITIES)[number]
export type PackLicense = (typeof PACK_LICENSES)[number]

export const EDITION_LABEL: Record<Edition, string> = {
  '2024': '5.5e (2024)',
  '2014': '5e (2014)',
}

export const VISIBILITY_LABEL: Record<PackVisibility, string> = {
  public: 'Everyone',
  dms: 'All game masters',
  campaigns: 'Chosen campaigns',
  private: 'Only the site admin',
}

/** One word for where a pack comes from, so everything uploaded is sorted the same way. */
export type Ruleset = 'srd' | '5e' | '5.5e'
export const RULESETS: readonly Ruleset[] = ['srd', '5e', '5.5e']
export const RULESET_LABEL: Record<Ruleset, string> = { srd: 'SRD', '5e': '5e', '5.5e': '5.5e' }

/** The SRD (CC-BY) is its own group; any other pack is 5e (2014 rules) or 5.5e (2024 rules). */
export function rulesetOf(pack: { license: string; edition: string }): Ruleset {
  if (pack.license === 'cc-by-4.0') return 'srd'
  return pack.edition === '2014' ? '5e' : '5.5e'
}

/**
 * Who may read what, for the screens. The database (RLS) is the real gate; these lists only keep the
 * screens from offering what the database will refuse. Keep them in step with
 * public.compendium_player_category() and public.compendium_dm_only_category()
 * (migration 20261229120000_compendium_player_categories.sql).
 */

/** Entry categories a player reads in a pack for game masters ('dms'): the ones that go on the character sheet. */
export const PLAYER_ENTRY_CATEGORIES = [
  'species',
  'class',
  'subclass',
  'background',
  'feat',
  'class-option',
  'character-option',
  'language',
  'condition',
  'action',
  'item-property',
] as const

/** Every kind a player reads in a 'dms' pack: the entry categories above plus spells. */
export const PLAYER_CREATION_KINDS: readonly CompendiumKind[] = [...PLAYER_ENTRY_CATEGORIES, 'spell']

/** Kinds only a game master (or the site admin) reads, in any pack, public ones included. */
export const DM_ONLY_KINDS: readonly CompendiumKind[] = ['monster', 'trap', 'hazard', 'object']

/**
 * The kinds a reader sees on the compendium screens: all for a game master, only the player kinds for
 * a player. Items, deities and the rest are not offered to a player (in 'dms' packs the database refuses
 * them; in public and campaign packs it still allows them, the screens just do not list them).
 */
export function visibleKinds(isDm: boolean): CompendiumKind[] {
  const all: CompendiumKind[] = [...TYPED_KINDS, ...ENTRY_CATEGORIES]
  return isDm ? all : all.filter((k) => PLAYER_CREATION_KINDS.includes(k))
}

export function isKindVisible(kind: CompendiumKind, isDm: boolean): boolean {
  return isDm || PLAYER_CREATION_KINDS.includes(kind)
}

/** The category a compendium screen opens on: the bestiary for a game master, the classes for a player. */
export function defaultKind(isDm: boolean): CompendiumKind {
  return isDm ? 'monster' : 'class'
}

export const SRD_PACK_ID = '5d2a0000-0000-4000-8000-000000000001'
export const HOMEBREW_PACK_ID = '5d2a0000-0000-4000-8000-000000000002'

export const SRD_ATTRIBUTION =
  'This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.'
