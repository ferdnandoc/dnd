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
      placed: { range_ft: 60 },
    });
  });

  it('leaves spells for one target and spells without a save alone', () => {
    for (const slug of ['hold-person', 'fire-bolt', 'disintegrate', 'phantasmal-force', 'mass-cure-wounds', 'fog-cloud', 'ice-knife', 'spirit-guardians']) {
      expect(area(slug), slug).toBeNull();
    }
  });

  it('marks a cube cast at a distance as placed, with the range of the spell', () => {
    expect(area('hypnotic-pattern')).toEqual({ shape: 'cube', size_ft: 30, placed: { range_ft: 120 } });
    expect(area('slow')).toEqual({ shape: 'cube', size_ft: 40, placed: { range_ft: 120 } });
    expect(area('web')).toEqual({ shape: 'cube', size_ft: 20, placed: { range_ft: 60 } });
  });

  it('keeps at the caster a cube whose size is printed as the range', () => {
    const description = 'Each creature in a 15-foot Cube originating from you makes a saving throw.';
    expect(spellAreaOf({ range_text: '15 feet', description, data: {} })).toEqual({ shape: 'cube', size_ft: 15 });
  });

  it('does not take the limit of a chosen object for an area', () => {
    const description = 'Choose a flame that fits within a 5-foot cube within range. Each creature within 10 feet of it makes a saving throw.';
    expect(spellAreaOf({ range_text: '60 feet', description, data: {} })).toBeNull();
  });

  it('accepts an empty description', () => {
    expect(spellAreaOf({ range_text: null, description: null, data: {} })).toBeNull();
  });
});
