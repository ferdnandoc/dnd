// Pure rules for reinforcements: monsters the game master adds to a combat that is already running.
// The new combatants roll their own initiative and enter the order where it puts them. Everybody
// already in the fight keeps the initiative value, the bonus and the relative order they have
// (including a manual reorder by the game master), and the turn in progress does not move,
// because the current turn follows the combatant id and not the position.

import { compareInitiative, type InitiativeEntry } from '@/lib/combat';
import type { DraftEntry } from '@/lib/preparedDrafts';

export type OrderedCombatant = InitiativeEntry & { turnOrder: number };

export type OrderChange = { id: string; initiative: number | null; initiative_bonus: number; turn_order: number };

export const MAX_TURN_ORDER = 999;

/**
 * Inserts the new combatants into the current order without re-sorting the others.
 * `current` is in tracker order. Each new combatant goes before the first existing one that sorts
 * after it by the usual initiative rules (highest first, none last), or at the end.
 * `changes` lists only who must be written: the new combatants and the ones whose position moved.
 * Initiative and bonus of the existing combatants are passed through untouched.
 */
export function planReinforcementOrder(
  current: readonly OrderedCombatant[],
  added: readonly InitiativeEntry[],
): { order: string[]; changes: OrderChange[] } {
  const byId = new Map<string, InitiativeEntry>();
  for (const c of current) byId.set(c.id, c);
  const order = current.map((c) => c.id);
  for (const a of [...added].sort(compareInitiative)) {
    if (byId.has(a.id)) continue;
    byId.set(a.id, a);
    const at = order.findIndex((id) => compareInitiative(a, byId.get(id)!) < 0);
    if (at < 0) order.push(a.id);
    else order.splice(at, 0, a.id);
  }
  const previousOrder = new Map(current.map((c) => [c.id, c.turnOrder]));
  const addedIds = new Set(added.map((a) => a.id));
  const changes: OrderChange[] = [];
  order.forEach((id, i) => {
    const turnOrder = Math.min(i, MAX_TURN_ORDER);
    if (!addedIds.has(id) && previousOrder.get(id) === turnOrder) return;
    const e = byId.get(id)!;
    changes.push({ id, initiative: e.initiative, initiative_bonus: e.bonus, turn_order: turnOrder });
  });
  return { order, changes };
}

/** Quantity per monster of a prepared encounter, keeping only monsters the bestiary still has. */
export function draftToWanted<M extends { slug: string }>(
  entries: readonly DraftEntry[],
  monsters: ReadonlyMap<string, M>,
): { chosen: { monster: M; quantity: number }[]; missing: number } {
  const order: string[] = [];
  const counts = new Map<string, number>();
  for (const e of entries) {
    if (!counts.has(e.monster_slug)) order.push(e.monster_slug);
    counts.set(e.monster_slug, (counts.get(e.monster_slug) ?? 0) + 1);
  }
  const chosen: { monster: M; quantity: number }[] = [];
  let missing = 0;
  for (const slug of order) {
    const quantity = counts.get(slug) ?? 0;
    const monster = monsters.get(slug);
    if (monster) chosen.push({ monster, quantity });
    else missing += quantity;
  }
  return { chosen, missing };
}

/** Merges quantities into a chosen list (one line per monster, capped per monster). */
export function mergeChosen<M extends { slug: string }>(
  list: readonly { monster: M; quantity: number }[],
  extra: readonly { monster: M; quantity: number }[],
  maxPerMonster: number,
): { monster: M; quantity: number }[] {
  const out = list.map((c) => ({ ...c }));
  for (const x of extra) {
    const at = out.findIndex((c) => c.monster.slug === x.monster.slug);
    if (at >= 0) out[at] = { ...out[at], quantity: Math.min(maxPerMonster, out[at].quantity + x.quantity) };
    else out.push({ monster: x.monster, quantity: Math.min(maxPerMonster, x.quantity) });
  }
  return out;
}

export const REINFORCEMENT_HELP =
  'Reinforcements join the combat in progress. Each new monster rolls its own initiative and enters the order where it lands. The initiative of everyone else stays as it is.';

export function reinforcementDoneText(added: number, rolled: number): string {
  const n = `${added} reinforcement${added === 1 ? '' : 's'} added.`;
  if (rolled >= added) return `${n} Initiative rolled.`;
  return `${n} Initiative could not be rolled for ${added - rolled}. Use "Roll missing" in the tracker.`;
}
