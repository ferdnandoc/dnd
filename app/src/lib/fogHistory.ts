/**
 * Undo history for fog edits: a stack of earlier "revealed cells" lists, newest last.
 * Pure and immutable so it is easy to test; the board keeps the stack in React state.
 * It lives on the client only (a reload starts a new history) and holds at most
 * MAX_FOG_UNDO snapshots, so memory stays small even for large maps.
 */

export type FogSnapshot = ReadonlyArray<readonly [number, number]>;

export const MAX_FOG_UNDO = 10;

/** Adds a snapshot on top; the oldest one is dropped once the stack is full. */
export function pushFogHistory<T extends FogSnapshot>(history: readonly T[], snapshot: T, max = MAX_FOG_UNDO): T[] {
  const next = [...history, snapshot];
  return next.length > max ? next.slice(next.length - max) : next;
}

/** Takes the newest snapshot off the stack, or null when there is nothing to undo. */
export function popFogHistory<T extends FogSnapshot>(history: readonly T[]): { snapshot: T; rest: T[] } | null {
  if (history.length === 0) return null;
  return { snapshot: history[history.length - 1], rest: history.slice(0, -1) };
}
