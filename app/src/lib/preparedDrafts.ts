// Pure helpers for the prepared encounter drafts (table prepared_encounters).
// A draft keeps one entry per token; the screen shows quantities per monster.
// The database is the authority (limits are checked by a trigger); these helpers only
// build valid entries and keep the manual order.

import { tokenCellsForSize } from '@/lib/compendium';
import { nextMonsterLabels, placeTokens } from '@/lib/combat';

export const MAX_DRAFT_MONSTERS = 50;
export const MAX_DRAFT_NAME = 80;
export const MAX_DRAFT_NOTES = 5000;
export const DEFAULT_GRID = { cols: 20, rows: 20 };

export type DraftEntry = { monster_slug: string; label: string; grid_col: number; grid_row: number };

export type WantedMonster = { slug: string; name: string; size: string | null; quantity: number };

function isCell(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 999;
}

/** Reads the monsters jsonb of a draft. Malformed items are dropped instead of throwing. */
export function parseDraftEntries(raw: unknown): DraftEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: DraftEntry[] = [];
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const r = item as Record<string, unknown>;
    if (typeof r.monster_slug !== 'string' || typeof r.label !== 'string') continue;
    if (!isCell(r.grid_col) || !isCell(r.grid_row)) continue;
    out.push({ monster_slug: r.monster_slug, label: r.label, grid_col: r.grid_col, grid_row: r.grid_row });
  }
  return out;
}

/** Quantity per monster, in order of first appearance. */
export function countBySlug(entries: readonly DraftEntry[]): { slug: string; quantity: number }[] {
  const order: string[] = [];
  const counts = new Map<string, number>();
  for (const e of entries) {
    if (!counts.has(e.monster_slug)) order.push(e.monster_slug);
    counts.set(e.monster_slug, (counts.get(e.monster_slug) ?? 0) + 1);
  }
  return order.map((slug) => ({ slug, quantity: counts.get(slug) ?? 0 }));
}

export type ReconcileResult = { entries: DraftEntry[]; shortfall: number };

/**
 * Builds the entry list for the wanted quantities. With keepPositions, existing entries of a
 * monster keep their label and cell (the first `quantity` of them); only the missing ones are
 * placed, around `origin`, away from `occupied` (the other tokens of the map) and from the
 * kept entries. Without it (a new map), every entry is placed again.
 * `shortfall` counts entries that found no free cell (they are left out).
 */
export function reconcileEntries(args: {
  current: readonly DraftEntry[];
  wanted: readonly WantedMonster[];
  keepPositions: boolean;
  origin: { col: number; row: number };
  gridCols: number;
  gridRows: number;
  occupied: readonly { col: number; row: number; sizeCells: number }[];
}): ReconcileResult {
  const sizeBySlug = new Map(args.wanted.map((w) => [w.slug, tokenCellsForSize(w.size)]));
  const taken = [...args.occupied];
  const entries: DraftEntry[] = [];
  const labels: string[] = [];
  const missing: number[] = [];

  args.wanted.forEach((w, i) => {
    const kept = args.keepPositions ? args.current.filter((e) => e.monster_slug === w.slug).slice(0, w.quantity) : [];
    for (const e of kept) {
      entries.push(e);
      labels.push(e.label);
      taken.push({ col: e.grid_col, row: e.grid_row, sizeCells: sizeBySlug.get(w.slug) ?? 1 });
    }
    missing[i] = w.quantity - kept.length;
  });

  let shortfall = 0;
  args.wanted.forEach((w, i) => {
    const need = missing[i];
    if (need <= 0) return;
    const sizeCells = sizeBySlug.get(w.slug) ?? 1;
    const spots = placeTokens({
      origin: args.origin,
      count: need,
      sizeCells,
      gridCols: args.gridCols,
      gridRows: args.gridRows,
      occupied: taken,
    });
    const names = nextMonsterLabels(w.name, spots.length, labels);
    spots.forEach((spot, j) => {
      taken.push({ col: spot.col, row: spot.row, sizeCells });
      labels.push(names[j]);
      entries.push({ monster_slug: w.slug, label: names[j], grid_col: spot.col, grid_row: spot.row });
    });
    shortfall += need - spots.length;
  });
  return { entries, shortfall };
}

/** "Ambush" -> "Ambush (copy)", then "Ambush (copy 2)", never over the name limit. */
export function duplicateName(name: string, existing: readonly string[]): string {
  const base = name.replace(/ \(copy(?: \d+)?\)$/, '');
  const taken = new Set(existing);
  for (let n = 1; n < 1000; n++) {
    const suffix = n === 1 ? ' (copy)' : ` (copy ${n})`;
    const candidate = `${base.slice(0, MAX_DRAFT_NAME - suffix.length).trimEnd()}${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
  return base.slice(0, MAX_DRAFT_NAME);
}

/** Moves one draft up (-1) or down (1) and returns the ids with their new sort_order. */
export function reorderDrafts(orderedIds: readonly string[], id: string, dir: -1 | 1): { id: string; sort_order: number }[] {
  const out = [...orderedIds];
  const i = out.indexOf(id);
  const j = i + dir;
  if (i >= 0 && j >= 0 && j < out.length) [out[i], out[j]] = [out[j], out[i]];
  return out.map((draftId, sort_order) => ({ id: draftId, sort_order }));
}

export type DraftNameCheck = { ok: true; name: string } | { ok: false; message: string };

export function checkDraftName(raw: string): DraftNameCheck {
  const name = raw.trim();
  if (name.length === 0) return { ok: false, message: 'Give the encounter a name.' };
  if (name.length > MAX_DRAFT_NAME) return { ok: false, message: `The name can have at most ${MAX_DRAFT_NAME} characters.` };
  return { ok: true, name };
}

/** Short messages for the errors the database raises (no raw database text on screen). */
export function draftSaveError(message: string | null | undefined): string {
  const m = (message ?? '').toLowerCase();
  if (m.includes('unknown monster')) return 'A monster of this encounter is not available in the compendium any more. Remove it and save again.';
  if (m.includes('map must belong')) return 'That map belongs to another campaign.';
  if (m.includes('not the campaign dm') || m.includes('row-level security')) return 'Only the game master can prepare encounters.';
  if (m.includes('already in an encounter')) return 'This encounter is already in play. End it before changing its monsters.';
  return 'Could not save the encounter. Check your connection and try again.';
}
