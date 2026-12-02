/** Pure helpers for deleting a campaign: the typed-name check and the notice after it. */

/** Trims the ends and collapses any run of whitespace (including non-breaking spaces) to one space. */
export function normalizeCampaignName(name: string): string {
  return name.replace(/\s+/g, ' ').trim();
}

/**
 * True when what the game master typed is the campaign name, ignoring extra spaces. Letter case
 * counts: the point is to make them read the name, not to be lenient.
 */
export function campaignNameMatches(typed: string, campaignName: string): boolean {
  const expected = normalizeCampaignName(campaignName);
  return expected !== '' && normalizeCampaignName(typed) === expected;
}

/** What the campaigns list shows after a delete. The name comes from the query string, so it is capped. */
export function campaignDeletedNotice(name: string | null | undefined): string {
  const clean = normalizeCampaignName(name ?? '').slice(0, 80);
  return clean ? `The campaign "${clean}" was deleted.` : 'The campaign was deleted.';
}
