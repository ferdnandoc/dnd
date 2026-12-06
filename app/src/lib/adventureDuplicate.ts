// "Duplicate as prepared": copies an encounter of an installed adventure into a draft of the game
// master. Pure helpers only; nothing here writes to the adventure data (the original is untouched).

import { MAX_DRAFT_MONSTERS, MAX_DRAFT_NAME, MAX_DRAFT_NOTES, duplicateName } from '@/lib/preparedDrafts';

export type AdventureObjectRow = { object_type: string; source_key: string; target_id: string };

/** Scene key of a map: the key of the 'scene' object whose target is the map. */
export function sceneKeyOfMap(objects: readonly AdventureObjectRow[], mapId: string): string | null {
  return objects.find((o) => o.object_type === 'scene' && o.target_id === mapId)?.source_key ?? null;
}

/** '<scene>/<token>#<n>' -> { scene, token }. */
function splitTokenKey(sourceKey: string): { scene: string; token: string } | null {
  const slash = sourceKey.indexOf('/');
  if (slash < 0) return null;
  return { scene: sourceKey.slice(0, slash), token: sourceKey.slice(slash + 1).replace(/#[0-9]+$/, '') };
}

/**
 * Ids of the tokens (created by the installer) that an encounter lists in token_keys. Same rule
 * as start_adventure_encounter: one object row per installed position, matched by the token key
 * inside the scene of the encounter's map.
 */
export function adventureTokenIds(
  objects: readonly AdventureObjectRow[],
  sceneKey: string | null,
  tokenKeys: readonly string[],
): string[] {
  const wanted = new Set(tokenKeys);
  const out: string[] = [];
  for (const o of objects) {
    if (o.object_type !== 'token') continue;
    const k = splitTokenKey(o.source_key);
    if (!k || !wanted.has(k.token)) continue;
    if (sceneKey !== null && k.scene !== sceneKey) continue;
    out.push(o.target_id);
  }
  return out;
}

export type SourceToken = { monster_slug: string | null; grid_col: number; grid_row: number };

export type AdventureDraftPlan = {
  /** Quantity per monster, in order of first appearance. */
  counts: { slug: string; quantity: number }[];
  /** Cell next to which the copies are placed: the first original token, so they land in the same room. */
  origin: { col: number; row: number };
  /** Tokens left out because they are not bestiary monsters (scenery, notes), or beyond the draft limit. */
  skipped: number;
};

/** What a draft needs from the original tokens. Returns null when there is no monster to copy. */
export function planAdventureDraft(tokens: readonly SourceToken[]): AdventureDraftPlan | null {
  const monsters = tokens.filter((t): t is SourceToken & { monster_slug: string } => !!t.monster_slug);
  if (monsters.length === 0) return null;
  const kept = monsters.slice(0, MAX_DRAFT_MONSTERS);
  const order: string[] = [];
  const counts = new Map<string, number>();
  for (const t of kept) {
    if (!counts.has(t.monster_slug)) order.push(t.monster_slug);
    counts.set(t.monster_slug, (counts.get(t.monster_slug) ?? 0) + 1);
  }
  return {
    counts: order.map((slug) => ({ slug, quantity: counts.get(slug) ?? 0 })),
    origin: { col: kept[0].grid_col, row: kept[0].grid_row },
    skipped: tokens.length - kept.length,
  };
}

/** The adventure name when free, otherwise "<name> (copy)", "(copy 2)"... */
export function adventureDraftName(name: string, existing: readonly string[]): string {
  const base = name.trim().slice(0, MAX_DRAFT_NAME).trimEnd() || 'Encounter';
  return existing.includes(base) ? duplicateName(base, existing) : base;
}

export function adventureDraftNotes(notes: string | null | undefined): string {
  return (notes ?? '').slice(0, MAX_DRAFT_NOTES);
}

export const DUPLICATE_NO_MONSTERS = 'This encounter has no bestiary monsters to copy.';
export const DUPLICATE_FAILED = 'Could not copy this encounter. Check your connection and try again.';

export function duplicateDoneText(name: string, skipped: number): string {
  const base = `Copied to "My encounters" as "${name}". The original is unchanged.`;
  return skipped > 0 ? `${base} ${skipped} token${skipped === 1 ? ' was' : 's were'} not copied.` : base;
}
