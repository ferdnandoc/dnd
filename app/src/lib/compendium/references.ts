import type { CompendiumKind } from './kinds'

export type Ref = { path: string; kind: CompendiumKind; slug: string }
export type RefIssue = {
  kind: CompendiumKind
  slug: string
  path: string
  target: { kind: CompendiumKind; slug: string }
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function isKind(v: unknown): v is CompendiumKind {
  return typeof v === 'string'
}

function slugList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []
}

/** Starting equipment: `[{option, items: [{slug, quantity}], gold_gp}]`. */
function equipmentRefs(value: unknown, path: string, out: Ref[]) {
  if (!Array.isArray(value)) return
  value.forEach((opt, i) => {
    if (!isPlainObject(opt) || !Array.isArray(opt.items)) return
    opt.items.forEach((it, j) => {
      if (isPlainObject(it) && typeof it.slug === 'string') {
        out.push({ path: `${path}.${i}.items.${j}.slug`, kind: 'item', slug: it.slug })
      }
    })
  })
}

/** Every slug a record points to, with the kind it must have. */
export function collectReferences(kind: CompendiumKind, record: Record<string, unknown>): Ref[] {
  const out: Ref[] = []

  if (Array.isArray(record.relations)) {
    record.relations.forEach((r, i) => {
      if (isPlainObject(r) && isKind(r.kind) && typeof r.slug === 'string') {
        out.push({ path: `relations.${i}`, kind: r.kind, slug: r.slug })
      }
    })
  }

  if (kind === 'subclass') {
    if (typeof record.class_slug === 'string') out.push({ path: 'class_slug', kind: 'class', slug: record.class_slug })
    if (Array.isArray(record.granted_spells)) {
      record.granted_spells.forEach((g, i) => {
        if (!isPlainObject(g)) return
        slugList(g.spell_slugs).forEach((slug, j) =>
          out.push({ path: `granted_spells.${i}.spell_slugs.${j}`, kind: 'spell', slug }),
        )
      })
    }
  }

  if (kind === 'background') {
    if (typeof record.origin_feat_slug === 'string') {
      out.push({ path: 'origin_feat_slug', kind: 'feat', slug: record.origin_feat_slug })
    }
    equipmentRefs(record.starting_equipment, 'starting_equipment', out)
  }

  if (kind === 'class') equipmentRefs(record.starting_equipment, 'starting_equipment', out)

  if (kind === 'class-option') {
    slugList(record.class_slugs).forEach((slug, i) => out.push({ path: `class_slugs.${i}`, kind: 'class', slug }))
  }

  if (kind === 'item' && isPlainObject(record.weapon_detail) && typeof record.weapon_detail.mastery === 'string') {
    out.push({ path: 'weapon_detail.mastery', kind: 'item-property', slug: record.weapon_detail.mastery })
  }

  if (kind === 'item' && isPlainObject(record.data)) {
    const { magic, tool } = record.data
    if (isPlainObject(magic)) {
      if (Array.isArray(magic.spells)) {
        magic.spells.forEach((s, i) => {
          if (isPlainObject(s) && typeof s.slug === 'string') {
            out.push({ path: `data.magic.spells.${i}.slug`, kind: 'spell', slug: s.slug })
          }
        })
      }
      if (typeof magic.variant_of === 'string') {
        out.push({ path: 'data.magic.variant_of', kind: 'item', slug: magic.variant_of })
      }
    }
    if (isPlainObject(tool)) {
      slugList(tool.craft).forEach((slug, i) => out.push({ path: `data.tool.craft.${i}`, kind: 'item', slug }))
    }
  }

  if (kind === 'cult') {
    if (typeof record.deity_slug === 'string') out.push({ path: 'deity_slug', kind: 'deity', slug: record.deity_slug })
    if (typeof record.hooks_table === 'string') out.push({ path: 'hooks_table', kind: 'table', slug: record.hooks_table })
    slugList(record.boon_slugs).forEach((slug, i) => out.push({ path: `boon_slugs.${i}`, kind: 'boon', slug }))
  }

  if (kind === 'psionic') {
    slugList(record.class_slugs).forEach((slug, i) => out.push({ path: `class_slugs.${i}`, kind: 'class', slug }))
  }

  if (kind === 'table' && Array.isArray(record.entries)) {
    record.entries.forEach((e, i) => {
      if (isPlainObject(e) && isPlainObject(e.ref) && isKind(e.ref.kind) && typeof e.ref.slug === 'string') {
        out.push({ path: `entries.${i}.ref`, kind: e.ref.kind, slug: e.ref.slug })
      }
    })
  }

  if ((kind === 'deck' || kind === 'vehicle') && typeof record.item_slug === 'string') {
    out.push({ path: 'item_slug', kind: 'item', slug: record.item_slug })
  }

  return out
}

/**
 * References that point nowhere. `known` holds `kind:slug` of entries that
 * exist elsewhere (the database, other files); the records given are known too.
 */
export function checkReferences(
  records: { kind: CompendiumKind; record: Record<string, unknown> }[],
  known: ReadonlySet<string>,
): RefIssue[] {
  const all = new Set(known)
  for (const { kind, record } of records) {
    if (typeof record.slug === 'string') all.add(`${kind}:${record.slug}`)
  }
  const issues: RefIssue[] = []
  for (const { kind, record } of records) {
    for (const ref of collectReferences(kind, record)) {
      if (!all.has(`${ref.kind}:${ref.slug}`)) {
        issues.push({
          kind,
          slug: typeof record.slug === 'string' ? record.slug : '',
          path: ref.path,
          target: { kind: ref.kind, slug: ref.slug },
        })
      }
    }
  }
  return issues
}
