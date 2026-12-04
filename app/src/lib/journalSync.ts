/** Live sync for the journal: topic names and the listen specs (kept pure so they can be tested). */

/** Broadcast topic shared by every member of the campaign (the payload carries no data). */
export function journalBroadcastTopic(campaignId: string): string {
  return `journal-live:${campaignId}`;
}

export const JOURNAL_CHANGED_EVENT = 'journal-changed';

export const JOURNAL_RELOAD_WAIT_MS = 250;

/**
 * Postgres Changes cannot be trusted alone for handouts: DELETE events ignore column filters (they
 * only carry the primary key) and an UPDATE that hides a handout is never delivered to the player,
 * because the new row fails RLS. So every signal just means "reload the list"; the payload is ignored.
 */
export function journalListens(campaignId: string) {
  return [
    { event: '*' as const, schema: 'public', table: 'campaign_journal', filter: `campaign_id=eq.${campaignId}` },
    { event: 'DELETE' as const, schema: 'public', table: 'campaign_journal' },
  ];
}
