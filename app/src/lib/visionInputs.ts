// From board rows (tokens, map) to the inputs of vision.ts, and back to how each token is drawn.

import { parseSenses } from '@/lib/senses';
import type { MapRow, TokenRow } from '@/lib/types';
import type { Footprint, LightSource, Observer, VisionResult, VisionTarget } from '@/lib/vision';

export type MapLightLike = { col: number; row: number; kind: 'light' | 'darkness'; bright_ft: number; dim_ft: number };
export type TokenMode = 'normal' | 'dim' | 'gray' | 'ally-unseen' | 'tremor';

export function footprintOf(t: { grid_col: number; grid_row: number; size_cells: number }): Footprint {
  return { col: t.grid_col, row: t.grid_row, size: Math.max(1, Math.ceil(t.size_cells)) };
}

export function observerOf(t: TokenRow, blinded: boolean): Observer {
  return { id: t.id, ...footprintOf(t), senses: parseSenses(t.senses), blinded, flying: false };
}

/** Observers of one viewer: the tokens that user owns. */
export function observersFor(tokens: TokenRow[], viewerUserId: string, blindedTokenIds: ReadonlySet<string>): Observer[] {
  return tokens.filter((t) => t.owner_user_id === viewerUserId).map((t) => observerOf(t, blindedTokenIds.has(t.id)));
}

export function targetsFrom(tokens: TokenRow[]): VisionTarget[] {
  return tokens.map((t) => ({ id: t.id, ...footprintOf(t), invisible: false, ethereal: false, flying: false }));
}

/** In F1 only map lights count; tokens become light sources later. */
export function lightSourcesFrom(_tokens: TokenRow[], lights: ReadonlyArray<MapLightLike>): LightSource[] {
  return lights.map((l) => ({
    col: l.col,
    row: l.row,
    size: 1,
    kind: l.kind,
    brightFt: l.bright_ft,
    dimFt: l.dim_ft,
  }));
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
