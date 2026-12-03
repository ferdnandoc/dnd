import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  DM_ONLY_KINDS,
  PLAYER_CREATION_KINDS,
  PLAYER_ENTRY_CATEGORIES,
  defaultKind,
  isKindVisible,
  visibleKinds,
  EDITIONS,
  EDITION_LABEL,
  ENTRY_CATEGORIES,
  HOMEBREW_PACK_ID,
  KIND_GROUP,
  KIND_LABEL,
  PACK_LICENSES,
  PACK_VISIBILITIES,
  RULESETS,
  RULESET_LABEL,
  VISIBILITY_LABEL,
  rulesetOf,
  SRD_ATTRIBUTION,
  SRD_PACK_ID,
  TYPED_KINDS,
  isCompendiumKind,
  tableOf,
} from './kinds'

describe('compendium kinds', () => {
  it('has 24 generic categories and 27 kinds in total', () => {
    expect(ENTRY_CATEGORIES.length).toBe(24)
    expect(TYPED_KINDS.length + ENTRY_CATEGORIES.length).toBe(27)
  })

  it('labels and groups cover exactly the 27 kinds', () => {
    const all = [...TYPED_KINDS, ...ENTRY_CATEGORIES].sort()
    expect(new Set(all).size).toBe(27)
    expect(Object.keys(KIND_LABEL).sort()).toEqual(all)
    expect(Object.keys(KIND_GROUP).sort()).toEqual(all)
  })

  it('uses the exact labels and groups from the plan', () => {
    expect(KIND_LABEL.monster).toBe('Bestiary')
    expect(KIND_LABEL['character-option']).toBe('Other Character Creation Options')
    expect(KIND_LABEL.gift).toBe('Supernatural Gifts & Rewards')
    expect(KIND_LABEL['bastion-facility']).toBe('Bastions')
    expect(KIND_GROUP.class).toBe('character')
    expect(KIND_GROUP.language).toBe('character')
    expect(KIND_GROUP['item-property']).toBe('rules')
    expect(KIND_GROUP.monster).toBe('bestiary')
    expect(KIND_GROUP.vehicle).toBe('gear')
    expect(KIND_GROUP.deck).toBe('gear')
    expect(KIND_GROUP.trap).toBe('dm')
    expect(KIND_GROUP.table).toBe('dm')
  })

  it('maps kinds to tables', () => {
    expect(tableOf('monster')).toBe('compendium_monsters')
    expect(tableOf('spell')).toBe('compendium_spells')
    expect(tableOf('item')).toBe('compendium_items')
    expect(tableOf('feat')).toBe('compendium_entries')
  })

  it('isCompendiumKind accepts only known kinds', () => {
    expect(isCompendiumKind('trap')).toBe(true)
    expect(isCompendiumKind('weapon')).toBe(false)
    expect(isCompendiumKind(3)).toBe(false)
  })

  it('exports editions, visibilities, licenses and pack ids', () => {
    expect([...EDITIONS]).toEqual(['2024', '2014'])
    expect([...PACK_VISIBILITIES]).toEqual(['public', 'dms', 'campaigns', 'private'])
    expect([...PACK_LICENSES]).toEqual(['cc-by-4.0', 'own', 'personal-copy', 'other'])
    expect(EDITION_LABEL).toEqual({ '2024': '5.5e (2024)', '2014': '5e (2014)' })
    expect(SRD_PACK_ID).toBe('5d2a0000-0000-4000-8000-000000000001')
    expect(HOMEBREW_PACK_ID).toBe('5d2a0000-0000-4000-8000-000000000002')
  })

  it('has the exact SRD attribution', () => {
    expect(SRD_ATTRIBUTION).toBe(
      'This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.',
    )
  })
})

describe('rulesetOf', () => {
  it('puts the CC-BY pack in SRD whatever its edition', () => {
    expect(rulesetOf({ license: 'cc-by-4.0', edition: '2024' })).toBe('srd')
    expect(rulesetOf({ license: 'cc-by-4.0', edition: '2014' })).toBe('srd')
  })
  it('sorts every other pack by edition', () => {
    expect(rulesetOf({ license: 'personal-copy', edition: '2014' })).toBe('5e')
    expect(rulesetOf({ license: 'own', edition: '2024' })).toBe('5.5e')
    expect(rulesetOf({ license: 'other', edition: '2024' })).toBe('5.5e')
  })
  it('has a label for each ruleset', () => {
    for (const r of RULESETS) expect(RULESET_LABEL[r]).toBeTruthy()
  })
})

const MIGRATION = join(__dirname, '../../../supabase/migrations/20261229120000_compendium_player_categories.sql')

describe('player and game master kinds', () => {
  it('a game master sees all 27 kinds', () => {
    expect(visibleKinds(true)).toHaveLength(27)
  })

  it('a player sees only the sheet kinds: the 11 entry categories and spells', () => {
    const kinds = visibleKinds(false)
    expect(kinds).toHaveLength(12)
    expect([...kinds].sort()).toEqual([...PLAYER_CREATION_KINDS].sort())
    for (const k of ['class-option', 'character-option', 'language', 'condition', 'action', 'item-property', 'spell']) {
      expect(kinds).toContain(k)
    }
    for (const k of ['monster', 'trap', 'hazard', 'object', 'item', 'deity', 'gift', 'cult', 'bastion-facility', 'deck', 'vehicle', 'disease', 'boon', 'table', 'psionic']) {
      expect(kinds).not.toContain(k)
    }
  })

  it('the player kinds are real kinds and never overlap the game-master-only ones', () => {
    for (const k of PLAYER_CREATION_KINDS) expect(isCompendiumKind(k)).toBe(true)
    for (const k of DM_ONLY_KINDS) expect(PLAYER_CREATION_KINDS).not.toContain(k)
  })

  it('isKindVisible and defaultKind follow the role', () => {
    expect(isKindVisible('monster', true)).toBe(true)
    expect(isKindVisible('monster', false)).toBe(false)
    expect(isKindVisible('item', false)).toBe(false)
    expect(isKindVisible('deity', false)).toBe(false)
    expect(isKindVisible('spell', false)).toBe(true)
    expect(isKindVisible('language', false)).toBe(true)
    expect(defaultKind(true)).toBe('monster')
    expect(defaultKind(false)).toBe('class')
    expect(isKindVisible(defaultKind(false), false)).toBe(true)
  })

  it('the lists match the SQL functions of the migration', () => {
    const sql = readFileSync(MIGRATION, 'utf8')
    const listOf = (fn: string) => {
      const m = sql.match(new RegExp(`function public\\.${fn}\\(p_category text\\)[\\s\\S]*?select p_category in \\(([^)]*)\\)`))
      return (m?.[1] ?? '').split(',').map((s) => s.trim().replace(/'/g, '')).filter(Boolean).sort()
    }
    expect(listOf('compendium_player_category')).toEqual([...PLAYER_ENTRY_CATEGORIES].sort())
    expect(listOf('compendium_dm_only_category')).toEqual(DM_ONLY_KINDS.filter((k) => k !== 'monster').sort())
  })

  it('the pure category functions have no SET clause, so the planner can inline them', () => {
    const sql = readFileSync(MIGRATION, 'utf8')
    for (const fn of ['compendium_player_category', 'compendium_dm_only_category']) {
      const m = sql.match(new RegExp(`create function public\\.${fn}[\\s\\S]*?\\$\\$\\n`, 'g'))
      expect(m?.[0]).toBeTruthy()
      expect(m?.[0]).not.toMatch(/set search_path/i)
    }
  })
})

describe('pack visibility', () => {
  it('offers the game master option and labels all of them', () => {
    expect(PACK_VISIBILITIES).toContain('dms')
    for (const v of PACK_VISIBILITIES) expect(VISIBILITY_LABEL[v]).toBeTruthy()
  })
})
