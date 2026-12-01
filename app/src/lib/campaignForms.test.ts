import { describe, expect, it, vi } from 'vitest';
import { buildInviteMessage, copyText, joinErrorMessage } from '@/lib/campaignForms';

describe('joinErrorMessage', () => {
  it('separates already a member from a wrong code', () => {
    expect(joinErrorMessage({ code: '23505' })).toBe('You are already in this campaign.');
    expect(joinErrorMessage({ code: '23503' })).toMatch(/does not match any campaign/);
    expect(joinErrorMessage({ code: '22P02' })).toMatch(/does not match any campaign/);
  });
  it('explains a missing site invite and falls back for the rest', () => {
    expect(joinErrorMessage({ code: '42501' })).toMatch(/invite list/);
    expect(joinErrorMessage({ code: 'XX000' })).toBe('Could not join the campaign. Try again.');
    expect(joinErrorMessage(null)).toBe('Could not join the campaign. Try again.');
  });
});

describe('buildInviteMessage', () => {
  it('includes the campaign, site, code and the three steps', () => {
    const text = buildInviteMessage({ campaignName: 'Lost Mine', siteUrl: 'https://vtt.example', code: 'abc-123' });
    expect(text).toContain('"Lost Mine"');
    expect(text).toContain('https://vtt.example');
    expect(text).toContain('abc-123');
    expect(text.indexOf("1.")).toBeLessThan(text.indexOf("2."));
    expect(text.indexOf("2.")).toBeLessThan(text.indexOf("3."));
  });
});

describe('copyText', () => {
  it('uses the async clipboard when it works', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const legacy = vi.fn();
    expect(await copyText('x', { writeText }, legacy)).toBe(true);
    expect(writeText).toHaveBeenCalledWith('x');
    expect(legacy).not.toHaveBeenCalled();
  });
  it('falls back when the clipboard is missing or rejects', async () => {
    expect(await copyText('x', undefined, () => true)).toBe(true);
    const writeText = vi.fn().mockRejectedValue(new Error('denied'));
    expect(await copyText('x', { writeText }, () => true)).toBe(true);
  });
  it('returns false when everything fails', async () => {
    expect(await copyText('x', undefined, () => false)).toBe(false);
    expect(
      await copyText('x', undefined, () => {
        throw new Error('no');
      }),
    ).toBe(false);
  });
});
