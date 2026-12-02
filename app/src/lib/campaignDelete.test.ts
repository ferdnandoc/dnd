import { describe, expect, it } from 'vitest';
import { campaignDeletedNotice, campaignNameMatches, normalizeCampaignName } from './campaignDelete';

describe('normalizeCampaignName', () => {
  it('trims and collapses whitespace', () => {
    expect(normalizeCampaignName('  Lost   Mine \t of\nPhandelver  ')).toBe('Lost Mine of Phandelver');
  });
  it('treats a non-breaking space as a space', () => {
    expect(normalizeCampaignName('Lost Mine')).toBe('Lost Mine');
  });
});

describe('campaignNameMatches', () => {
  it('accepts the exact name', () => {
    expect(campaignNameMatches('Curse of Strahd', 'Curse of Strahd')).toBe(true);
  });
  it('ignores extra spaces on either side', () => {
    expect(campaignNameMatches('  Curse   of Strahd ', 'Curse of  Strahd')).toBe(true);
  });
  it('is case sensitive', () => {
    expect(campaignNameMatches('curse of strahd', 'Curse of Strahd')).toBe(false);
  });
  it('rejects a partial or different name', () => {
    expect(campaignNameMatches('Curse of', 'Curse of Strahd')).toBe(false);
    expect(campaignNameMatches('', 'Curse of Strahd')).toBe(false);
  });
  it('never matches when the campaign name is blank', () => {
    expect(campaignNameMatches('', '   ')).toBe(false);
  });
});

describe('campaignDeletedNotice', () => {
  it('names the campaign', () => {
    expect(campaignDeletedNotice('Test run')).toBe('The campaign "Test run" was deleted.');
  });
  it('falls back without a name and caps a long one', () => {
    expect(campaignDeletedNotice(null)).toBe('The campaign was deleted.');
    expect(campaignDeletedNotice('x'.repeat(200))).toBe(`The campaign "${'x'.repeat(80)}" was deleted.`);
  });
});
