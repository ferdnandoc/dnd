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

/**
 * The DELETE listener cannot be filtered by campaign (Realtime ignores filters on DELETE), so every
 * client receives the DELETE of every campaign, carrying only the primary key. A client only needs to
 * reload when the id is one it holds: an entry it never saw (another campaign, or one hidden from the
 * player) changes nothing on screen. The payload is read only to compare ids, never rendered.
 */
export function deleteConcernsKnownEntry(payload: unknown, knownIds: ReadonlySet<string>): boolean {
  if (typeof payload !== 'object' || payload === null) return true; // unreadable: reload to stay safe
  const old = (payload as { old?: unknown }).old;
  if (typeof old !== 'object' || old === null) return true;
  const id = (old as { id?: unknown }).id;
  if (typeof id !== 'string') return true;
  return knownIds.has(id);
}
