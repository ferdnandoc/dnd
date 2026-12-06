import { describe, expect, it } from 'vitest';
import { ACTIVE_ENCOUNTER_MESSAGE, START_FAILED_MESSAGE, parseStartResult, skippedWarning, startErrorMessage } from './adventureStart';

describe('parseStartResult', () => {
  it('reads the first row', () => {
    expect(parseStartResult([{ out_encounter_id: 'e1', out_skipped_tokens: 2 }])).toEqual({ encounterId: 'e1', skipped: 2 });
  });
  it('accepts a bare object and clamps a bad skipped count', () => {
    expect(parseStartResult({ out_encounter_id: 'e1', out_skipped_tokens: -3 })).toEqual({ encounterId: 'e1', skipped: 0 });
    expect(parseStartResult([{ out_encounter_id: 'e1' }])).toEqual({ encounterId: 'e1', skipped: 0 });
  });
  it('rejects empty or malformed data', () => {
    expect(parseStartResult([])).toBeNull();
    expect(parseStartResult(null)).toBeNull();
    expect(parseStartResult([{ out_encounter_id: '' }])).toBeNull();
    expect(parseStartResult([{ out_encounter_id: 5 }])).toBeNull();
  });
});

describe('startErrorMessage', () => {
  it('maps the active encounter refusal', () => {
    expect(startErrorMessage({ message: 'map already has an active encounter' })).toBe(ACTIVE_ENCOUNTER_MESSAGE);
    expect(ACTIVE_ENCOUNTER_MESSAGE).toBe('This map already has an active encounter. End it first.');
  });
  it('hides database text otherwise', () => {
    expect(startErrorMessage({ message: 'not the campaign dm' })).toBe(START_FAILED_MESSAGE);
    expect(startErrorMessage(null)).toBe(START_FAILED_MESSAGE);
  });
});

describe('skippedWarning', () => {
  it('is empty for none and pluralizes', () => {
    expect(skippedWarning(0)).toBe('');
    expect(skippedWarning(1)).toContain('1 token ');
    expect(skippedWarning(3)).toContain('3 tokens ');
  });
});
