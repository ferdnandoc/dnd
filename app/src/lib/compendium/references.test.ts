import { describe, expect, it } from 'vitest'
import { checkReferences, collectReferences } from './references'

const known = (...keys: string[]) => new Set(keys)

describe('collectReferences', () => {
  it('reads relations of any kind', () => {
    expect(
      collectReferences('feat', { relations: [{ type: 'see-also', kind: 'spell', slug: 'shield' }] }),
    ).toEqual([{ path: 'relations.0', kind: 'spell', slug: 'shield' }])
  })
  it('reads class_slug and granted spells of a subclass', () => {
    const refs = collectReferences('subclass', {
      class_slug: 'cleric',
      granted_spells: [{ level: 3, spell_slugs: ['bless', 'cure-wounds'] }],
    })
    expect(refs.map((r) => `${r.kind}:${r.slug}`)).toEqual(['class:cleric', 'spell:bless', 'spell:cure-wounds'])
  })
  it('reads the origin feat and the equipment of a background', () => {
    const refs = collectReferences('background', {
      origin_feat_slug: 'alert',
      starting_equipment: [{ option: 'A', items: [{ slug: 'srd_chain-mail', quantity: 1 }] }],
    })
    expect(refs.map((r) => `${r.kind}:${r.slug}`)).toEqual(['feat:alert', 'item:srd_chain-mail'])
  })
  it('reads the equipment of a class and the classes of a class option', () => {
    expect(
      collectReferences('class', { starting_equipment: [{ option: 'A', items: [{ slug: 'srd_dagger' }] }] })[0],
    ).toMatchObject({ kind: 'item', slug: 'srd_dagger' })
    expect(collectReferences('class-option', { class_slugs: ['warlock'] })).toEqual([
      { path: 'class_slugs.0', kind: 'class', slug: 'warlock' },
    ])
  })
  it('reads weapon mastery, deck and vehicle items', () => {
    expect(collectReferences('item', { weapon_detail: { mastery: 'cleave' } })).toEqual([
      { path: 'weapon_detail.mastery', kind: 'item-property', slug: 'cleave' },
    ])
    expect(collectReferences('deck', { item_slug: 'deck-of-many-things' })[0].kind).toBe('item')
    expect(collectReferences('vehicle', { item_slug: 'srd_rowboat' })[0].kind).toBe('item')
  })
  it('reads the refs of table rows', () => {
    expect(
      collectReferences('table', {
        entries: [{ min: 1, max: 1, text: 'a' }, { min: 2, max: 2, text: 'b', ref: { kind: 'monster', slug: 'goblin-warrior' } }, 7],
      }),
    ).toEqual([{ path: 'entries.1.ref', kind: 'monster', slug: 'goblin-warrior' }])
  })
  it('reads the links of a cult and the classes of a psionic', () => {
    expect(
      collectReferences('cult', { deity_slug: 'd', hooks_table: 't', boon_slugs: ['b1', 'b2'] }).map((r) => `${r.kind}:${r.slug}`),
    ).toEqual(['deity:d', 'table:t', 'boon:b1', 'boon:b2'])
    expect(collectReferences('psionic', { class_slugs: ['wizard'] })).toEqual([
      { path: 'class_slugs.0', kind: 'class', slug: 'wizard' },
    ])
  })
  it('reads the spells, variants and crafted items of an item', () => {
    expect(
      collectReferences('item', {
        data: { magic: { spells: [{ slug: 'fireball' }, { slug: 3 }], variant_of: 'srd_weapon' }, tool: { craft: ['srd_lock'] } },
      }).map((r) => `${r.path} ${r.kind}:${r.slug}`),
    ).toEqual([
      'data.magic.spells.0.slug spell:fireball',
      'data.magic.variant_of item:srd_weapon',
      'data.tool.craft.0 item:srd_lock',
    ])
    expect(collectReferences('item', { data: 'x' })).toEqual([])
  })
  it('ignores records without references and malformed values', () => {
    expect(collectReferences('spell', { name: 'x' })).toEqual([])
    expect(collectReferences('subclass', { class_slug: 3, granted_spells: 'x' })).toEqual([])
  })
})

describe('checkReferences', () => {
  it('flags a subclass that points to a missing class', () => {
    const issues = checkReferences([{ kind: 'subclass', record: { slug: 'x-champion', class_slug: 'x' } }], known())
    expect(issues).toEqual([
      { kind: 'subclass', slug: 'x-champion', path: 'class_slug', target: { kind: 'class', slug: 'x' } },
    ])
  })
  it('accepts a class found in the known set or in the same list', () => {
    const sub = { kind: 'subclass' as const, record: { slug: 'fighter-champion', class_slug: 'fighter' } }
    expect(checkReferences([sub], known('class:fighter'))).toEqual([])
    expect(checkReferences([sub, { kind: 'class', record: { slug: 'fighter' } }], known())).toEqual([])
  })
  it('accepts a background whose origin feat exists', () => {
    const bg = { kind: 'background' as const, record: { slug: 'acolyte', origin_feat_slug: 'magic-initiate-cleric' } }
    expect(checkReferences([bg], known('feat:magic-initiate-cleric'))).toEqual([])
    expect(checkReferences([bg], known())).toHaveLength(1)
  })
  it('resolves srd_chain-mail against the item seed', () => {
    const bg = {
      kind: 'background' as const,
      record: { slug: 'soldier', starting_equipment: [{ option: 'A', items: [{ slug: 'srd_chain-mail', quantity: 1 }] }] },
    }
    expect(checkReferences([bg], known('item:srd_chain-mail'))).toEqual([])
    expect(checkReferences([bg], known('item:chain-mail'))).toHaveLength(1)
  })
  it('does not mix kinds with the same slug', () => {
    const bg = { kind: 'background' as const, record: { slug: 'a', origin_feat_slug: 'alert' } }
    expect(checkReferences([bg], known('spell:alert'))).toHaveLength(1)
  })
})
