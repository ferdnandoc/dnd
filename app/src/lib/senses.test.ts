import { describe, expect, it } from 'vitest';
import {
  NO_SENSES,
  deriveSenses,
  formatSenses,
  isValidSenseValue,
  parseSenses,
  sensesToJson,
  type SenseEffect,
} from './senses';

const S = (partial: Partial<typeof NO_SENSES>) => ({ ...NO_SENSES, ...partial });
const sense = (source: string, range_ft: number, s: SenseEffect['sense'] = 'darkvision'): SenseEffect => ({
  type: 'sense',
  sense: s,
  range_ft,
  source,
});
const bonus = (source: string, range_ft: number, s: SenseEffect['sense'] = 'darkvision'): SenseEffect => ({
  type: 'sense_bonus',
  sense: s,
  range_ft,
  source,
});

describe('parseSenses', () => {
  it('keeps valid keys and ignores unknown ones', () => {
    expect(parseSenses({ darkvision: 60, passive_perception: 9 })).toEqual(S({ darkvision: 60 }));
  });
  it('turns invalid values into 0', () => {
    expect(parseSenses({ darkvision: '60', truesight: -5, blindsight: 1001, tremorsense: 10.5 })).toEqual(NO_SENSES);
  });
  it('is tolerant of non objects', () => {
    expect(parseSenses(null)).toEqual(NO_SENSES);
    expect(parseSenses([])).toEqual(NO_SENSES);
    expect(parseSenses('x')).toEqual(NO_SENSES);
  });
});

describe('sensesToJson', () => {
  it('keeps only positive values in SENSE_KEYS order', () => {
    const json = sensesToJson(S({ truesight: 30, darkvision: 120 }));
    expect(json).toEqual({ darkvision: 120, truesight: 30 });
    expect(Object.keys(json)).toEqual(['darkvision', 'truesight']);
  });
  it('gives an empty object for no senses', () => {
    expect(sensesToJson(NO_SENSES)).toEqual({});
  });
});

describe('formatSenses', () => {
  it('lists senses with labels in order', () => {
    expect(formatSenses(S({ darkvision: 60, devils_sight: 120 }))).toBe("Darkvision 60 ft, Devil's Sight 120 ft");
  });
  it('gives an empty string for no senses', () => {
    expect(formatSenses(NO_SENSES)).toBe('');
  });
});

describe('isValidSenseValue', () => {
  it('accepts integers from 0 to 1000 only', () => {
    expect([0, 1000, 1001, -1, 2.5, '5'].map(isValidSenseValue)).toEqual([true, true, false, false, false, false]);
  });
});

describe('deriveSenses', () => {
  it('does not stack an item with the species sense', () => {
    expect(deriveSenses([sense('species', 60), sense('item', 60)]).darkvision).toBe(60);
  });
  it('takes the largest base, not the sum', () => {
    expect(deriveSenses([sense('species', 60), sense('spell', 150)]).darkvision).toBe(150);
  });
  it('adds a bonus to an existing sense', () => {
    expect(deriveSenses([sense('species', 60), bonus('goggles', 60)]).darkvision).toBe(120);
  });
  it('grants the range when the base is 0', () => {
    expect(deriveSenses([bonus('goggles', 60)]).darkvision).toBe(60);
  });
  it('counts the same bonus source once', () => {
    expect(deriveSenses([sense('species', 60), bonus('goggles', 60), bonus('goggles', 60)]).darkvision).toBe(120);
  });
  it('takes the max base then adds the bonus', () => {
    expect(deriveSenses([sense('drow', 120), sense('spell', 150), bonus('goggles', 60)]).darkvision).toBe(210);
  });
  it('caps at 1000', () => {
    expect(deriveSenses([sense('spell', 990), bonus('goggles', 60)]).darkvision).toBe(1000);
  });
  it('keeps senses independent and ignores invalid ranges', () => {
    const r = deriveSenses([sense('a', 30, 'truesight'), sense('b', Number.NaN), sense('c', -5), bonus('d', 2.5)]);
    expect(r).toEqual(S({ truesight: 30 }));
  });
});
