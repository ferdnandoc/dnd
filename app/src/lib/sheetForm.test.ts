import { describe, expect, it } from 'vitest';
import { diffForm, parseIntDraft, rebaseForm } from '@/lib/sheetForm';

type F = { name: string; tags: string[]; ideals: string; hit_points_current: number };
const baseline: F = { name: 'A', tags: ['x'], ideals: '', hit_points_current: 10 };

describe('diffForm', () => {
  it('is empty when equal', () => {
    expect(diffForm(baseline, { ...baseline })).toEqual({});
    expect(diffForm(baseline, { ...baseline, tags: ['x'] })).toEqual({});
  });
  it('returns changed keys', () => {
    expect(diffForm(baseline, { ...baseline, name: 'B', tags: ['x', 'y'] })).toEqual({ name: 'B', tags: ['x', 'y'] });
  });
});

describe('rebaseForm', () => {
  it('takes remote values for untouched keys', () => {
    const form = { ...baseline, ideals: 'mine' };
    const r = rebaseForm(baseline, form, { hit_points_current: 4 });
    expect(r.form.hit_points_current).toBe(4);
    expect(r.baseline.hit_points_current).toBe(4);
    expect(r.form.ideals).toBe('mine');
    expect(diffForm(r.baseline, r.form)).toEqual({ ideals: 'mine' });
  });
  it('keeps the user value on conflict', () => {
    const form = { ...baseline, name: 'mine' };
    const r = rebaseForm(baseline, form, { name: 'remote' });
    expect(r.form.name).toBe('mine');
    expect(r.baseline.name).toBe('remote');
    expect(diffForm(r.baseline, r.form)).toEqual({ name: 'mine' });
  });
  it('ignores unknown keys', () => {
    const r = rebaseForm(baseline, baseline, { bogus: 1 } as unknown as Partial<F>);
    expect(r.baseline).toEqual(baseline);
    expect('bogus' in r.form).toBe(false);
  });
});

describe('parseIntDraft', () => {
  const adj = { min: -20, max: 20 };
  it('accepts empty and a lone minus only when negatives are allowed', () => {
    expect(parseIntDraft('', adj)).toEqual({ draft: '', value: null });
    expect(parseIntDraft('-', adj)).toEqual({ draft: '-', value: null });
    expect(parseIntDraft('-', { min: 1, max: 30 })).toBeNull();
  });
  it('parses and clamps', () => {
    expect(parseIntDraft('-1', adj)).toEqual({ draft: '-1', value: -1 });
    expect(parseIntDraft('18', { min: 1, max: 30 })).toEqual({ draft: '18', value: 18 });
    expect(parseIntDraft('99', { min: 1, max: 30 })).toEqual({ draft: '99', value: 30 });
    expect(parseIntDraft('-25', adj)).toEqual({ draft: '-25', value: -20 });
    expect(parseIntDraft('007', { min: 1, max: 30 })).toEqual({ draft: '007', value: 7 });
  });
  it('rejects other characters', () => {
    for (const t of ['1a', '1.5', '--1', '1-', ' 1']) expect(parseIntDraft(t, adj)).toBeNull();
  });
});
