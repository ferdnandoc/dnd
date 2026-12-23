import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { spellAreaOf } from './spellAreaText';

type Spell = { slug: string; range_text: string | null; description: string | null; data: unknown };
const srd = JSON.parse(readFileSync(join(__dirname, '../../supabase/seed-data/spells.json'), 'utf8')) as Spell[];
const area = (slug: string) => spellAreaOf(srd.find((s) => s.slug === slug)!);

describe('spellAreaOf', () => {
  it('reads the area from the text of the catalog spells, which carry no data.area', () => {
    expect(area('fireball')).toEqual({ shape: 'sphere', size_ft: 20 });
    expect(area('burning-hands')).toEqual({ shape: 'cone', size_ft: 15 });
    expect(area('lightning-bolt')).toEqual({ shape: 'line', size_ft: 100 });
    expect(area('sunbeam')).toEqual({ shape: 'line', size_ft: 60 });
    expect(area('thunderwave')).toEqual({ shape: 'cube', size_ft: 15 });
    expect(area('flame-strike')).toEqual({ shape: 'cylinder', size_ft: 10 });
  });

  it('prefers the structured area', () => {
    expect(spellAreaOf({ range_text: '60 feet', description: 'Each creature in a 20-foot-radius Sphere makes a saving throw.', data: { area: { shape: 'cube', size_ft: 10 } } })).toEqual({
      shape: 'cube',
      size_ft: 10,
    });
  });

  it('leaves spells for one target and spells without a save alone', () => {
    for (const slug of ['hold-person', 'fire-bolt', 'disintegrate', 'phantasmal-force', 'mass-cure-wounds', 'fog-cloud', 'ice-knife', 'spirit-guardians']) {
      expect(area(slug), slug).toBeNull();
    }
  });

  it('skips a cube placed at a distance: the template of a cube starts at the caster', () => {
    expect(area('hypnotic-pattern')).toBeNull();
    expect(area('web')).toBeNull();
  });

  it('accepts an empty description', () => {
    expect(spellAreaOf({ range_text: null, description: null, data: {} })).toBeNull();
  });
});
