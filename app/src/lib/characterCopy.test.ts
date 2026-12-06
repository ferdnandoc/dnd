import { describe, expect, it, vi } from 'vitest';
import { copyFailureMessage, copyTargets, copyToCampaign } from './characterCopy';

describe('copyFailureMessage', () => {
  it('explains the same-campaign refusal', () => {
    expect(copyFailureMessage({ code: '22023' })).toContain('already in that campaign');
  });
  it('explains a membership refusal', () => {
    expect(copyFailureMessage({ code: '42501' })).toContain('belong to');
    expect(copyFailureMessage({ message: 'new row violates row-level security policy' })).toContain('belong to');
  });
  it('explains a sheet the user does not own', () => {
    expect(copyFailureMessage({ code: 'P0002' })).toContain('owner');
  });
  it('says offline first and never shows the raw message', () => {
    expect(copyFailureMessage({ code: '42501' }, false)).toContain('offline');
    expect(copyFailureMessage({ message: 'secret internals' })).not.toContain('secret');
  });
});

describe('copyTargets', () => {
  it('drops the current campaign and sorts by name', () => {
    const list = [
      { id: 'c', name: 'Zed' },
      { id: 'a', name: 'Alpha' },
      { id: 'b', name: 'Beta' },
    ];
    expect(copyTargets(list, 'b').map((c) => c.id)).toEqual(['a', 'c']);
  });
  it('is empty when the user has only one campaign', () => {
    expect(copyTargets([{ id: 'a', name: 'Alpha' }], 'a')).toEqual([]);
  });
});

describe('copyToCampaign', () => {
  it('returns the new id', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 'new-id', error: null });
    const r = await copyToCampaign({ rpc } as never, 'char', 'camp');
    expect(r).toEqual({ id: 'new-id' });
    expect(rpc).toHaveBeenCalledWith('copy_character_to_campaign', { p_character_id: 'char', p_campaign_id: 'camp' });
  });
  it('turns a database error into a sentence', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: '42501', message: 'x' } });
    const r = await copyToCampaign({ rpc } as never, 'char', 'camp');
    expect(r).toEqual({ error: expect.stringContaining('belong to') });
  });
});
