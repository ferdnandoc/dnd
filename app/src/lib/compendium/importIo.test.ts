import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import type { Database } from '@/lib/database.types'
import { fetchExisting, fetchExistingByNames, writePlan } from './importIo'
import type { ImportPlan, PlannedRecord } from './importPlan'
import type { CompendiumKind } from './kinds'

type Op = [string, ...unknown[]]
type Call = { table: string; ops: Op[] }
type Result = { data?: unknown; error?: { message: string } | null }

/** A chainable stand-in for the Supabase client: records every call, no network. */
function fakeClient(handler: (call: Call, n: number) => Result = () => ({ data: [], error: null })) {
  const calls: Call[] = []
  const client = {
    from(table: string) {
      const call: Call = { table, ops: [] }
      calls.push(call)
      const n = calls.length
      const q: Record<string, unknown> = {}
      for (const m of ['select', 'in', 'eq', 'or', 'limit', 'upsert']) {
        q[m] = (...args: unknown[]) => {
          call.ops.push([m, ...args])
          return q
        }
      }
      q.then = (resolve: (r: Result) => unknown) => resolve(handler(call, n))
      return q
    },
  }
  return { calls, supabase: client as unknown as SupabaseClient<Database> }
}

const opsNamed = (c: Call, name: string) => c.ops.filter((o) => o[0] === name)

function planned(kind: CompendiumKind, slug: string, status: PlannedRecord['status']): PlannedRecord {
  return {
    index: 1,
    kind,
    slug,
    name: slug,
    status,
    errors: [],
    warnings: [],
    row: status === 'invalid' ? null : { slug, name: slug },
    movesFromPack: null,
  }
}
function planOf(records: PlannedRecord[]): ImportPlan {
  return { records, counts: { new: 0, update: 0, unchanged: 0, invalid: 0, conflict: 0, warnings: 0 } }
}

describe('fetchExisting', () => {
  it('queries 450 spell slugs in three parts of 200, 200 and 50', async () => {
    const { calls, supabase } = fakeClient()
    const slugs = Array.from({ length: 450 }, (_, i) => `spell-${i}`)
    await fetchExisting(supabase, new Map([['spell', slugs]]))
    expect(calls.map((c) => c.table)).toEqual(['compendium_spells', 'compendium_spells', 'compendium_spells'])
    expect(calls.map((c) => (opsNamed(c, 'in')[0][2] as string[]).length)).toEqual([200, 200, 50])
    expect(opsNamed(calls[0], 'eq')).toEqual([])
  })
  it('filters the generic table by category', async () => {
    const { calls, supabase } = fakeClient()
    await fetchExisting(supabase, new Map([['feat', ['alert']]]))
    expect(calls[0].table).toBe('compendium_entries')
    expect(opsNamed(calls[0], 'eq')).toEqual([['eq', 'category', 'feat']])
  })
  it('maps rows, using the category as kind on the generic table', async () => {
    const { supabase } = fakeClient((c) => ({
      data:
        c.table === 'compendium_entries'
          ? [{ slug: 'alert', name: 'Alert', pack_id: 'p1', edition: '2024', category: 'feat' }]
          : [{ slug: 'hex', name: 'Hex', pack_id: 'p2', edition: '2014' }],
      error: null,
    }))
    const rows = await fetchExisting(
      supabase,
      new Map<CompendiumKind, string[]>([
        ['feat', ['alert']],
        ['spell', ['hex']],
      ]),
    )
    expect(rows.map((r) => [r.kind, r.slug, r.pack_id, r.name, r.edition])).toEqual([
      ['feat', 'alert', 'p1', 'Alert', '2024'],
      ['spell', 'hex', 'p2', 'Hex', '2014'],
    ])
    expect(rows[0].row.slug).toBe('alert')
  })
  it('splits long slugs by size too, so the request URL stays short', async () => {
    const { calls, supabase } = fakeClient()
    const slugs = Array.from({ length: 100 }, (_, i) => `x${i}-${'a'.repeat(100)}`)
    await fetchExisting(supabase, new Map([['spell', slugs]]))
    expect(calls.length).toBeGreaterThan(1)
    expect(calls.reduce((n, c) => n + (opsNamed(c, 'in')[0][2] as string[]).length, 0)).toBe(100)
  })
  it('throws the database message on error', async () => {
    const { supabase } = fakeClient(() => ({ data: null, error: { message: 'boom' } }))
    await expect(fetchExisting(supabase, new Map([['spell', ['a']]]))).rejects.toThrow('boom')
  })
})

describe('fetchExistingByNames', () => {
  it('queries the three typed tables and the generic one for the kinds present', async () => {
    const { calls, supabase } = fakeClient()
    await fetchExistingByNames(supabase, ['spell', 'feat', 'class'], ['Hex'])
    expect(calls.map((c) => c.table).sort()).toEqual(['compendium_entries', 'compendium_spells'])
    const generic = calls.find((c) => c.table === 'compendium_entries')!
    expect(opsNamed(generic, 'in')[0]).toEqual(['in', 'category', ['feat', 'class']])
  })
  it('escapes ilike wildcards and PostgREST separators in the names', async () => {
    const { calls, supabase } = fakeClient()
    await fetchExistingByNames(supabase, ['spell'], ['50% off_(x), "y"'])
    const filter = opsNamed(calls[0], 'or')[0][1] as string
    expect(filter).toBe('name.ilike."50\\\\% off\\\\_(x), \\"y\\""')
  })
  it('sends up to 200 names per query', async () => {
    const { calls, supabase } = fakeClient()
    await fetchExistingByNames(
      supabase,
      ['spell'],
      Array.from({ length: 450 }, (_, i) => `N${i}`),
    )
    expect(calls).toHaveLength(3)
  })
  it('returns rows without the full record', async () => {
    const { supabase } = fakeClient(() => ({
      data: [{ slug: 'hex', name: 'Hex', pack_id: 'p', edition: '2024' }],
      error: null,
    }))
    const rows = await fetchExistingByNames(supabase, ['spell'], ['Hex'])
    expect(rows).toEqual([{ kind: 'spell', slug: 'hex', pack_id: 'p', name: 'Hex', edition: '2024', row: {} }])
  })
})

describe('writePlan', () => {
  it('saves only new and update records, grouped by table', async () => {
    const { calls, supabase } = fakeClient()
    const progress: [number, number][] = []
    const res = await writePlan(
      supabase,
      planOf([
        planned('spell', 'a', 'new'),
        planned('spell', 'b', 'new'),
        planned('feat', 'c', 'update'),
        planned('spell', 'd', 'unchanged'),
        planned('spell', 'e', 'invalid'),
        planned('spell', 'f', 'conflict'),
      ]),
      (d, t) => progress.push([d, t]),
    )
    expect(res).toEqual({ saved: 3, error: null })
    expect(calls.map((c) => c.table)).toEqual(['compendium_spells', 'compendium_entries'])
    expect((opsNamed(calls[0], 'upsert')[0][1] as unknown[]).length).toBe(2)
    expect(progress).toEqual([
      [1, 2],
      [2, 2],
    ])
  })
  it('uses onConflict slug on typed tables and category,slug on the generic one', async () => {
    const { calls, supabase } = fakeClient()
    await writePlan(
      supabase,
      planOf([planned('monster', 'm', 'new'), planned('item', 'i', 'new'), planned('spell', 's', 'new'), planned('feat', 'f', 'new')]),
      () => {},
    )
    const conflict = Object.fromEntries(calls.map((c) => [c.table, (opsNamed(c, 'upsert')[0][2] as { onConflict: string }).onConflict]))
    expect(conflict).toEqual({
      compendium_monsters: 'slug',
      compendium_items: 'slug',
      compendium_spells: 'slug',
      compendium_entries: 'category,slug',
    })
  })
  it('does not turn missing columns into null', async () => {
    const { calls, supabase } = fakeClient()
    await writePlan(supabase, planOf([planned('spell', 's', 'new')]), () => {})
    expect((opsNamed(calls[0], 'upsert')[0][2] as { defaultToNull: boolean }).defaultToNull).toBe(false)
  })
  it('writes in parts of 200', async () => {
    const { calls, supabase } = fakeClient()
    const recs = Array.from({ length: 450 }, (_, i) => planned('spell', `s${i}`, 'new'))
    const res = await writePlan(supabase, planOf(recs), () => {})
    expect(res.saved).toBe(450)
    expect(calls.map((c) => (opsNamed(c, 'upsert')[0][1] as unknown[]).length)).toEqual([200, 200, 50])
  })
  it('stops at the first failure and reports the part', async () => {
    const { calls, supabase } = fakeClient((_c, n) => (n === 2 ? { error: { message: 'bad row' } } : { error: null }))
    const recs = Array.from({ length: 450 }, (_, i) => planned('spell', `s${i}`, 'new'))
    const res = await writePlan(supabase, planOf(recs), () => {})
    expect(res).toEqual({ saved: 200, error: { part: 2, total: 3, message: 'bad row' } })
    expect(calls).toHaveLength(2)
  })
  it('splits parts that would be too large to send', async () => {
    const { calls, supabase } = fakeClient()
    const fat = (slug: string): PlannedRecord => ({ ...planned('monster', slug, 'new'), row: { slug, blob: 'x'.repeat(600_000) } })
    const res = await writePlan(supabase, planOf([fat('a'), fat('b'), fat('c'), fat('d')]), () => {})
    expect(res.saved).toBe(4)
    expect(calls.length).toBeGreaterThan(1)
  })
})
