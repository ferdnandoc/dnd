import type { SupabaseClient } from '@supabase/supabase-js';
import type { BackgroundRef, ClassRef, SpeciesRef } from './build';

/**
 * Reads the compendium entries the creator offers. A database row keeps `slug`, `name` and
 * `summary` in columns and everything else in `data`; `flattenEntry` joins them back.
 */

export type CreatorOption<T> = T & { summary: string };

export type CreatorOptions = {
  classes: CreatorOption<ClassRef>[];
  species: CreatorOption<SpeciesRef>[];
  backgrounds: CreatorOption<BackgroundRef>[];
};

export function flattenEntry<T>(row: Record<string, unknown>): T {
  const data = row.data && typeof row.data === 'object' && !Array.isArray(row.data) ? (row.data as Record<string, unknown>) : {};
  return { ...data, slug: row.slug, name: row.name, summary: typeof row.summary === 'string' ? row.summary : '' } as T;
}

/** Keeps only entries that carry what the creator needs, so a half-filled homebrew row cannot break the screen. */
export function usableClass(c: Partial<ClassRef>): c is ClassRef {
  return !!c.slug && !!c.hit_die && Array.isArray(c.saving_throw_proficiencies) && !!c.skill_choices && Array.isArray(c.starting_equipment);
}
export function usableBackground(b: Partial<BackgroundRef>): b is BackgroundRef {
  return !!b.slug && Array.isArray(b.skill_proficiencies) && Array.isArray(b.ability_score_options) && b.ability_score_options.length === 3;
}
export function usableSpecies(s: Partial<SpeciesRef>): s is SpeciesRef {
  return !!s.slug && typeof s.speed?.walk === 'number';
}

export async function loadCreatorOptions(supabase: SupabaseClient): Promise<CreatorOptions> {
  const { data, error } = await supabase
    .from('compendium_entries')
    .select('category, slug, name, summary, data')
    .in('category', ['class', 'species', 'background'])
    .eq('edition', '2024')
    .order('name');
  if (error) throw error;
  const rows = (data ?? []) as Record<string, unknown>[];
  const of = (category: string) => rows.filter((r) => r.category === category).map((r) => flattenEntry<never>(r));
  return {
    classes: of('class').filter(usableClass),
    species: of('species').filter(usableSpecies),
    backgrounds: of('background').filter(usableBackground),
  } as CreatorOptions;
}
