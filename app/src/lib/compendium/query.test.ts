import { describe, expect, it } from 'vitest'
import { PAGE_SIZE, fetchEntriesBySlugs, fetchEntry, fetchPacks, searchIndex, searchKind } from './query'

type Call = [string, ...unknown[]]

/** A thenable query builder that records every call and resolves to `result`. */
function fakeClient(result: { data: unknown; error: unknown; count?: number | null }) {
  const calls: Call[] = []
  const builder: Record<string, unknown> = {}
  const record = (name: string) => (...args: unknown[]) => {
    calls.push([name, ...args])
    return builder
  }
  for (const m of ['select', 'eq', 'in', 'contains', 'gte', 'lte', 'textSearch', 'order', 'range', 'limit']) builder[m] = record(m)
  builder.maybeSingle = () => {
    calls.push(['maybeSingle'])
    return Promise.resolve(result)
  }
  builder.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => Promise.resolve(result).then(resolve, reject)
  const client = {
    from(table: string) {
      calls.push(['from', table])
      return builder
    },
  }
  return { client: client as never, calls }
}

describe('searchKind', () => {
  it('queries the typed table with prefix text, filters, order and range', async () => {
    const { client, calls } = fakeClient({ data: [{ slug: 'fireball' }], error: null, count: 7 })
    const res = await searchKind(client, {
      kind: 'spell',
      text: 'fire',
      facets: { level: '3', class: 'Wizard' },
      page: 0,
      withCount: true,
    })
    expect(res).toEqual({ rows: [{ slug: 'fireball' }], total: 7 })
    expect(calls).toEqual([
      ['from', 'compendium_spells'],
      ['select', '*', { count: 'exact' }],
      ['textSearch', 'search', 'fire:*', { config: 'simple' }],
      ['eq', 'level', 3],
      ['contains', 'classes', ['Wizard']],
      ['order', 'level'],
      ['order', 'name'],
      ['order', 'slug'],
      ['range', 0, PAGE_SIZE - 1],
    ])
  })

  it('always filters the generic table by category and skips the count when not asked', async () => {
    const { client, calls } = fakeClient({ data: [], error: null, count: null })
    const res = await searchKind(client, { kind: 'class-option', text: '  ', facets: { class: 'warlock' }, page: 2, withCount: false })
    expect(res).toEqual({ rows: [], total: null })
    expect(calls).toEqual([
      ['from', 'compendium_entries'],
      ['select', '*'],
      ['eq', 'category', 'class-option'],
      ['contains', 'data', { class_slugs: ['warlock'] }],
      ['order', 'name'],
      ['order', 'slug'],
      ['range', 100, 149],
    ])
  })

  it('applies gte and lte', async () => {
    const { client, calls } = fakeClient({ data: [], error: null })
    await searchKind(client, { kind: 'monster', text: '', facets: { cr: [1, 5] }, page: 0, withCount: false })
    expect(calls).toContainEqual(['gte', 'challenge_rating_decimal', 1])
    expect(calls).toContainEqual(['lte', 'challenge_rating_decimal', 5])
  })

  it('throws the database error', async () => {
    const { client } = fakeClient({ data: null, error: new Error('boom') })
    await expect(searchKind(client, { kind: 'item', text: '', facets: {}, page: 0, withCount: false })).rejects.toThrow('boom')
  })
})

describe('searchIndex', () => {
  it('searches the view with kinds and edition', async () => {
    const { client, calls } = fakeClient({ data: [{ kind: 'spell' }], error: null })
    const rows = await searchIndex(client, { text: 'Bola de fogo', kinds: ['spell', 'item'], edition: '2024', limit: 20 })
    expect(rows).toEqual([{ kind: 'spell' }])
    expect(calls).toEqual([
      ['from', 'compendium_index'],
      ['select', '*'],
      ['textSearch', 'search', 'bola:* & de:* & fogo:*', { config: 'simple' }],
      ['in', 'kind', ['spell', 'item']],
      ['eq', 'edition', '2024'],
      ['order', 'name'],
      ['limit', 20],
    ])
  })
  it('returns nothing for blank text', async () => {
    const { client, calls } = fakeClient({ data: [{ kind: 'spell' }], error: null })
    expect(await searchIndex(client, { text: ' ', kinds: null, edition: null, limit: 20 })).toEqual([])
    expect(calls).toEqual([])
  })
})

describe('fetchEntry and friends', () => {
  it('fetches a typed row by slug', async () => {
    const { client, calls } = fakeClient({ data: { slug: 'goblin' }, error: null })
    expect(await fetchEntry(client, 'monster', 'goblin')).toEqual({ slug: 'goblin' })
    expect(calls).toEqual([['from', 'compendium_monsters'], ['select', '*'], ['eq', 'slug', 'goblin'], ['maybeSingle']])
  })
  it('fetches a generic row by category and slug', async () => {
    const { client, calls } = fakeClient({ data: null, error: null })
    expect(await fetchEntry(client, 'feat', 'alert')).toBeNull()
    expect(calls).toEqual([
      ['from', 'compendium_entries'],
      ['select', '*'],
      ['eq', 'category', 'feat'],
      ['eq', 'slug', 'alert'],
      ['maybeSingle'],
    ])
  })
  it('maps entries by slug and skips empty lists', async () => {
    const { client, calls } = fakeClient({ data: [{ slug: 'a' }, { slug: 'b' }], error: null })
    const m = await fetchEntriesBySlugs(client, 'class', ['a', 'b'])
    expect([...m.keys()]).toEqual(['a', 'b'])
    expect(calls).toContainEqual(['in', 'slug', ['a', 'b']])
    const none = fakeClient({ data: [], error: null })
    expect((await fetchEntriesBySlugs(none.client, 'class', [])).size).toBe(0)
    expect(none.calls).toEqual([])
  })
  it('lists packs by name', async () => {
    const { client, calls } = fakeClient({ data: [{ id: '1' }], error: null })
    expect(await fetchPacks(client)).toEqual([{ id: '1' }])
    expect(calls).toEqual([['from', 'compendium_packs'], ['select', '*'], ['order', 'name']])
  })
})

describe('fetchSubclasses', () => {
  it('lists the subclasses of a class by name', async () => {
    const { fetchSubclasses } = await import('./query')
    const { client, calls } = fakeClient({ data: [{ slug: 'champion', name: 'Champion' }], error: null })
    expect(await fetchSubclasses(client, 'fighter')).toEqual([{ slug: 'champion', name: 'Champion' }])
    expect(calls).toEqual([
      ['from', 'compendium_entries'],
      ['select', 'slug, name'],
      ['eq', 'category', 'subclass'],
      ['eq', 'parent_slug', 'fighter'],
      ['order', 'name'],
    ])
  })
})

describe('findEntryByName', () => {
  it('returns the exact name match and ignores near ones', async () => {
    const { findEntryByName } = await import('./query')
    const { client } = fakeClient({
      data: [
        { kind: 'spell', slug: 'fire-bolt', name: 'Fire Bolt' },
        { kind: 'spell', slug: 'fireball', name: 'Fireball' },
      ],
      error: null,
    })
    expect(await findEntryByName(client, 'fireball')).toEqual({ kind: 'spell', slug: 'fireball' })
    expect(await findEntryByName(client, 'Fire')).toBeNull()
  })
})
