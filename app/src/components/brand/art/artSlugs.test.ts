import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BACKGROUND_SLUGS, CLASS_SLUGS, SPECIES_SLUGS, isBackgroundSlug, isClassSlug, isSpeciesSlug } from './artSlugs';

const seed = (file: string): string[] =>
  (JSON.parse(readFileSync(join(__dirname, '../../../../supabase/seed-data', file), 'utf8')) as { slug: string }[]).map((r) => r.slug);

describe('art covers the SRD seed', () => {
  it('has an illustration for every class', () => {
    expect([...CLASS_SLUGS].sort()).toEqual(seed('class.json').sort());
  });
  it('has an illustration for every species', () => {
    expect([...SPECIES_SLUGS].sort()).toEqual(seed('species.json').sort());
  });
  it('has an illustration for every background', () => {
    expect([...BACKGROUND_SLUGS].sort()).toEqual(seed('background.json').sort());
  });
});

describe('slug guards', () => {
  it('accept known slugs and refuse unknown ones', () => {
    expect(isClassSlug('wizard')).toBe(true);
    expect(isClassSlug('artificer')).toBe(false);
    expect(isSpeciesSlug('orc')).toBe(true);
    expect(isSpeciesSlug('wizard')).toBe(false);
    expect(isBackgroundSlug('sage')).toBe(true);
    expect(isBackgroundSlug('hermit')).toBe(false);
  });
});
