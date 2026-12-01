import type { TokenRow } from '@/lib/types';

/**
 * Applies a token UPDATE from realtime to the local list. A player only
 * receives UPDATEs for tokens RLS lets them read, so an UPDATE for an id that
 * is not in the list means the token just became visible (left the fog):
 * add it instead of ignoring it.
 */
export function upsertToken(prev: TokenRow[], updated: TokenRow): TokenRow[] {
  return prev.some((t) => t.id === updated.id) ? prev.map((t) => (t.id === updated.id ? updated : t)) : [...prev, updated];
}

/** Topic of the fixed broadcast channel shared by the DM and all players of a map. */
export function boardEventsTopic(mapId: string): string {
  return `board-events:${mapId}`;
}

/** True when a realtime channel (whose topic is prefixed with 'realtime:') has the given name. */
export function channelHasName(channelTopic: string, name: string): boolean {
  return channelTopic === name || channelTopic === `realtime:${name}`;
}
