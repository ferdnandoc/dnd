// From board rows (tokens, map) to the inputs of vision.ts, and back to how each token is drawn.

import { parseSenses } from '@/lib/senses';
import type { MapRow, TokenRow } from '@/lib/types';
import { DEFAULT_SHARPNESS, lightBlurFactor } from '@/lib/visionLook';
import type { Footprint, LightSource, Observer, VisionResult, VisionTarget } from '@/lib/vision';

export type MapLightLike = {
  col: number;
  row: number;
  kind: 'light' | 'darkness';
  bright_ft: number;
  dim_ft: number;
  /** Cone in degrees (missing or 360 is a full circle), the direction it points (0 up, clockwise) and how crisp its edge is. */
  light_angle?: number;
  light_rotation?: number;
  light_sharpness?: number;
};
export type TokenMode = 'normal' | 'dim' | 'gray' | 'ally-unseen' | 'tremor';

export function footprintOf(t: { grid_col: number; grid_row: number; size_cells: number }): Footprint {
  return { col: t.grid_col, row: t.grid_row, size: Math.max(1, Math.ceil(t.size_cells)) };
}

export function observerOf(t: TokenRow, blinded: boolean): Observer {
  return { id: t.id, ...footprintOf(t), senses: parseSenses(t.senses), blinded, flying: t.flying, fovDeg: t.vision_angle, facingDeg: t.rotation };
}

/** Observers of one viewer: the tokens that user owns. */
export function observersFor(tokens: TokenRow[], viewerUserId: string, blindedTokenIds: ReadonlySet<string>): Observer[] {
  return tokens.filter((t) => t.owner_user_id === viewerUserId).map((t) => observerOf(t, blindedTokenIds.has(t.id)));
}

export function targetsFrom(tokens: TokenRow[]): VisionTarget[] {
  return tokens.map((t) => ({
    id: t.id,
    ...footprintOf(t),
    invisible: t.invisible,
    ethereal: t.ethereal,
    flying: t.flying,
  }));
}

/**
 * Light sources: the map lights, plus every token that carries a light (from the bearer's footprint).
 * For a player (or "View as"), a token hidden from players lights nothing, so a light on the game
 * master layer never reveals an area (Roll20 regression R7). The viewer's own token is the one
 * exception: its owner can always see it, and only that owner's screen is computed from it.
 */
export function lightSourcesFrom(
  tokens: TokenRow[],
  lights: ReadonlyArray<MapLightLike>,
  opts: { forPlayer?: boolean; viewerUserId?: string } = {},
): LightSource[] {
  const out: LightSource[] = lights.map((l) => ({
    col: l.col,
    row: l.row,
    size: 1,
    kind: l.kind,
    brightFt: l.bright_ft,
    dimFt: l.dim_ft,
    // A full circle needs no cone test, so lights placed before the cone existed cost nothing extra.
    ...(l.light_angle !== undefined && l.light_angle < 360 ? { angleDeg: l.light_angle, dirDeg: l.light_rotation ?? 0 } : {}),
  }));
  for (const t of tokens) {
    if (t.light_bright_ft + t.light_dim_ft <= 0) continue;
    if (opts.forPlayer && !t.visible_to_players && t.owner_user_id !== opts.viewerUserId) continue;
    out.push({
      ...footprintOf(t),
      kind: 'light',
      brightFt: t.light_bright_ft,
      dimFt: t.light_dim_ft,
      // The beam points the way the token faces.
      angleDeg: t.light_angle,
      dirDeg: t.rotation,
    });
  }
  return out;
}

/**
 * Mirrors the read policy of map_lights for a player: with the fog off every light of the map, with
 * the fog on only the lights with a revealed cell inside the square box of ceil(range / 5) squares
 * around them (range: bright + dim for a light, bright for a darkness). The painted circle always fits
 * in that box, so the database never delivers fewer lights than the client draws. Used by "View as", so the
 * game master sees exactly what a player's browser receives.
 */
export function lightsVisibleAsPlayer<L extends MapLightLike>(map: MapRow, lights: ReadonlyArray<L>): L[] {
  if (!map.fog_enabled) return [...lights];
  return lights.filter((l) => {
    const reach = Math.ceil((l.kind === 'light' ? l.bright_ft + l.dim_ft : l.bright_ft) / 5);
    return map.fog_revealed_cells.some(
      ([c, r]) => c >= l.col - reach && c <= l.col + reach && r >= l.row - reach && r <= l.row + reach,
    );
  });
}

/** Mirrors the token RLS: the owner, or a visible token whose corner cell is revealed (or fog off). */
export function tokensVisibleAsPlayer(map: MapRow, tokens: TokenRow[], viewerUserId: string): TokenRow[] {
  const revealed = new Set(map.fog_revealed_cells.map(([c, r]) => `${c},${r}`));
  return tokens.filter(
    (t) =>
      t.owner_user_id === viewerUserId ||
      (t.visible_to_players && (!map.fog_enabled || revealed.has(`${t.grid_col},${t.grid_row}`))),
  );
}

const TINT_MODE: Record<1 | 2 | 3, TokenMode> = { 1: 'gray', 2: 'dim', 3: 'normal' };

export function playerTokenView(a: {
  map: MapRow;
  tokens: TokenRow[];
  viewerUserId: string;
  vision: VisionResult | null;
  cols: number;
  rows: number;
}): Record<string, TokenMode> {
  const out: Record<string, TokenMode> = {};
  for (const t of tokensVisibleAsPlayer(a.map, a.tokens, a.viewerUserId)) {
    if (t.owner_user_id === a.viewerUserId || !a.vision) {
      out[t.id] = 'normal';
      continue;
    }
    const ally = t.owner_user_id !== null;
    const tint = a.vision.visibleIds.has(t.id) ? a.vision.tint.get(t.id) : undefined;
    if (tint) out[t.id] = TINT_MODE[tint];
    else if (ally) out[t.id] = 'ally-unseen';
    else if (a.vision.tremorIds.has(t.id)) {
      const off = t.grid_col < 0 || t.grid_row < 0 || t.grid_col >= a.cols || t.grid_row >= a.rows;
      if (!off) out[t.id] = 'tremor';
    }
  }
  return out;
}

export function previewTokenView(a: { tokens: TokenRow[]; observerId: string; vision: VisionResult }): Record<string, TokenMode> {
  const out: Record<string, TokenMode> = {};
  for (const t of a.tokens) {
    if (t.id === a.observerId) out[t.id] = 'normal';
    else {
      const tint = a.vision.visibleIds.has(t.id) ? a.vision.tint.get(t.id) : undefined;
      if (tint) out[t.id] = TINT_MODE[tint];
      else if (a.vision.tremorIds.has(t.id)) out[t.id] = 'tremor';
    }
  }
  return out;
}

export function visionSummary(tokens: TokenRow[]): { withVision: number; unlinkedPlayerTokens: number } {
  let withVision = 0;
  let unlinked = 0;
  for (const t of tokens) {
    if (t.owner_user_id === null) continue;
    withVision++;
    if (t.kind === 'player' && !t.character_id) unlinked++;
  }
  return { withVision, unlinkedPlayerTokens: unlinked };
}

export function viewAsOptions(tokens: TokenRow[], names: Record<string, string>): { userId: string; label: string }[] {
  const first = new Map<string, string>();
  for (const t of tokens) {
    if (t.owner_user_id && !first.has(t.owner_user_id)) first.set(t.owner_user_id, t.label);
  }
  return Array.from(first, ([userId, label]) => ({ userId, label: names[userId] ?? label })).sort((a, b) =>
    a.label.localeCompare(b.label),
  );
}

/** Paint options: the first night tint set, the sharpness of the first observer token and the edge blur factor of the map lights. */
export function viewLookOf(
  observerTokens: ReadonlyArray<Pick<TokenRow, 'night_tint' | 'vision_sharpness'>>,
  lights: ReadonlyArray<Pick<MapLightLike, 'light_sharpness'>> = [],
): {
  nightTint: string | null;
  sharpness: number;
  lightBlur: number;
} {
  const tinted = observerTokens.find((t) => t.night_tint);
  const first = observerTokens[0];
  return {
    nightTint: tinted?.night_tint ?? null,
    sharpness: first ? first.vision_sharpness : DEFAULT_SHARPNESS,
    lightBlur: lightBlurFactor(lights.map((l) => l.light_sharpness)),
  };
}
