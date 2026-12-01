import { slugify } from '@/lib/compendium'
import type { Edition } from './kinds'

export type PackSlugInfo = { id: string; slug_prefix: string; edition: Edition }

const SLUG_RE = /^[a-z0-9]+([_-][a-z0-9]+)*$/

/**
 * Slug of a record: an explicit slug is kept as it came. Otherwise it is the
 * kebab-case name, with `-2014` for the old edition in a pack without prefix
 * (a prefixed pack already separates the editions), and the pack prefix first.
 */
export function slugForRecord(
  name: string,
  explicitSlug: string | undefined,
  pack: PackSlugInfo,
  edition: Edition,
): string {
  if (explicitSlug) return explicitSlug
  const base = slugify(name)
  const suffix = edition === '2014' && pack.slug_prefix === '' ? '-2014' : ''
  return `${pack.slug_prefix}${base}${suffix}`
}

export function slugProblems(slug: string, pack: PackSlugInfo): string[] {
  const problems: string[] = []
  if (pack.slug_prefix !== '' && !slug.startsWith(pack.slug_prefix)) {
    problems.push(`Slug must start with ${pack.slug_prefix}`)
  }
  if (slug.length < 1 || slug.length > 120 || !SLUG_RE.test(slug)) problems.push('Invalid slug')
  return problems
}

/** Lowercase, no accents, single spaces. Used for the possible-duplicate warning. */
export function normalizeName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}
