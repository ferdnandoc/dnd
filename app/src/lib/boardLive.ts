// Pure pieces of the ephemeral board channel: pings and who is online.
// Nothing here is saved; it all lives on a Supabase broadcast + presence channel.

export type Ping = { id: string; userId: string; name: string; x: number; y: number; at: number };
export type Presence = { userId: string; name: string };

export const PING_TTL_MS = 3000;
const PALETTE = ['#3FB6A8', '#E8873A', '#C9A0DC', '#7FB7FF', '#F2C94C', '#EB5757', '#6FCF97', '#F2994A'];

/** The same user always gets the same colour, on every screen. */
export function colorForUser(userId: string): string {
  let h = 0;
  for (let i = 0; i < userId.length; i++) h = (h * 31 + userId.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

/** Pings still on screen, newest last. */
export function activePings(pings: Ping[], now: number, ttl = PING_TTL_MS): Ping[] {
  return pings.filter((p) => now - p.at < ttl);
}

/** Adds a ping, replacing an older one by the same user so spamming does not stack. */
export function addPing(pings: Ping[], ping: Ping, now: number): Ping[] {
  return [...activePings(pings, now).filter((p) => p.userId !== ping.userId), ping];
}

/** Flattens a Supabase presenceState() into one entry per user (a user can have several tabs). */
export function presenceList(state: Record<string, Presence[]>): Presence[] {
  const byUser = new Map<string, Presence>();
  for (const metas of Object.values(state)) {
    for (const m of metas) if (m?.userId && !byUser.has(m.userId)) byUser.set(m.userId, { userId: m.userId, name: m.name || 'Player' });
  }
  return [...byUser.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Rejects malformed broadcast payloads before they reach the screen. */
export function parsePing(raw: unknown): Ping | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.userId !== 'string' || typeof r.x !== 'number' || typeof r.y !== 'number') return null;
  if (!Number.isFinite(r.x) || !Number.isFinite(r.y)) return null;
  return { id: typeof r.id === 'string' ? r.id : `${r.userId}-${r.at}`, userId: r.userId, name: typeof r.name === 'string' ? r.name.slice(0, 40) : 'Player', x: r.x, y: r.y, at: typeof r.at === 'number' ? r.at : Date.now() };
}
