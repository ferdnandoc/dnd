import { describe, expect, it } from 'vitest';
import { diffForm, rebaseForm } from '@/lib/sheetForm';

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
