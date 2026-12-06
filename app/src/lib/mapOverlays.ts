/** Pure helpers for map overlays: foreground (above the tokens) and effect markers (below them). */

export type OverlayLayer = 'foreground' | 'effect';
export type OverlayShape = 'image' | 'rect' | 'ellipse';

export type OverlayRow = {
  id: string;
  map_id: string;
  campaign_id: string;
  layer: OverlayLayer;
  shape: OverlayShape;
  name: string;
  image_path: string | null;
  color: string;
  opacity: number;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  visible_to_players: boolean;
  expires_at: string | null;
  created_at: string;
};

export const OVERLAY_COLORS = ['#E8873A', '#3FB6A8', '#ef4444', '#6d28d9', '#facc15', '#f8fafc'] as const;

/** The overlays of one layer that are alive at `now`. A game master also gets the ones not shown to players. */
export function overlaysOf(list: OverlayRow[], layer: OverlayLayer, now: number, showHidden: boolean): OverlayRow[] {
  return list.filter((o) => {
    if (o.layer !== layer) return false;
    if (o.expires_at && Date.parse(o.expires_at) <= now) return false;
    return showHidden || o.visible_to_players;
  });
}

/** Pixel box of an overlay on the board (the board pixel geometry is the same one the walls use). */
export function overlayBox(o: Pick<OverlayRow, 'x' | 'y' | 'w' | 'h'>, g: { cellSize: number; offsetX: number; offsetY: number }) {
  return { left: g.offsetX + o.x * g.cellSize, top: g.offsetY + o.y * g.cellSize, width: o.w * g.cellSize, height: o.h * g.cellSize };
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

type Patch = Partial<Pick<OverlayRow, 'x' | 'y' | 'w' | 'h' | 'opacity' | 'rotation'>>;

/** Bounds a patch to what the database accepts, so a typo in a number field never reaches it. Non-finite values are dropped. */
export function clampOverlayPatch(p: Patch): Patch {
  const out: Patch = {};
  const set = (k: keyof Patch, v: number | undefined, lo: number, hi: number) => {
    if (v === undefined || !Number.isFinite(v)) return;
    out[k] = Math.round(clamp(v, lo, hi) * 100) / 100;
  };
  set('x', p.x, -1000, 1000);
  set('y', p.y, -1000, 1000);
  set('w', p.w, 0.1, 1000);
  set('h', p.h, 0.1, 1000);
  set('opacity', p.opacity, 0.05, 1);
  if (p.rotation !== undefined && Number.isFinite(p.rotation)) out.rotation = ((Math.round(p.rotation) % 360) + 360) % 360;
  return out;
}

/** Minutes from now as an ISO timestamp (at most one day), or null for "until I remove it". */
export function expiryFromMinutes(minutes: number | null, now: number): string | null {
  if (minutes === null || !Number.isFinite(minutes) || minutes <= 0) return null;
  return new Date(now + Math.min(minutes, 24 * 60) * 60_000).toISOString();
}

/** The soonest future expiry among the overlays, so the board only wakes up when something has to disappear. */
export function nextExpiry(list: OverlayRow[], now: number): number | null {
  let best: number | null = null;
  for (const o of list) {
    if (!o.expires_at) continue;
    const t = Date.parse(o.expires_at);
    if (t > now && (best === null || t < best)) best = t;
  }
  return best;
}

export function applyOverlayEvent(
  prev: OverlayRow[],
  e: { eventType: 'INSERT' | 'UPDATE' | 'DELETE'; new: Record<string, unknown>; old: Record<string, unknown> },
): OverlayRow[] {
  if (e.eventType === 'DELETE') {
    const id = (e.old as { id?: string }).id;
    return id ? prev.filter((o) => o.id !== id) : prev;
  }
  const row = e.new as unknown as OverlayRow;
  if (!row?.id) return prev;
  return prev.some((o) => o.id === row.id) ? prev.map((o) => (o.id === row.id ? row : o)) : [...prev, row];
}

export const OVERLAY_SAVE_ERROR = 'Could not save. Try again.';

/** Storage path of an overlay image: inside the campaign folder, which the storage policy checks. */
export function overlayImagePath(campaignId: string, uuid: string, fileName: string): string {
  return `${campaignId}/foreground/${uuid}-${fileName}`;
}
