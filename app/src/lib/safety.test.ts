import { describe, expect, it } from 'vitest';
import { safetyItems, showsPauseNotice } from './safety';

describe('safetyItems', () => {
  it('reads one item per line and drops list marks, blanks and repeats', () => {
    expect(safetyItems('- Spiders\n\n  * Torture  \r\n• Gore\nspiders\n')).toEqual(['Spiders', 'Torture', 'Gore']);
  });
  it('keeps a dash that belongs to the text', () => {
    expect(safetyItems('-18 themes\nSelf-harm')).toEqual(['-18 themes', 'Self-harm']);
  });
  it('is empty for an empty text', () => {
    expect(safetyItems(' \n ')).toEqual([]);
  });
});

describe('showsPauseNotice', () => {
  it('shows a pause until it is closed, and a new one again', () => {
    expect(showsPauseNotice(null, null)).toBe(false);
    expect(showsPauseNotice('t1', null)).toBe(true);
    expect(showsPauseNotice('t1', 't1')).toBe(false);
    expect(showsPauseNotice('t2', 't1')).toBe(true);
    expect(showsPauseNotice(null, 't1')).toBe(false);
  });
});
