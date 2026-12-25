import { useCallback, useSyncExternalStore } from 'react';
import type { RollPayload } from '@/lib/dice';
import type { ChatMessage } from '@/lib/types';

/** A roll of the table log, as the 3D dice need it. */
export type StagedRoll = { id: string; userId: string | null; label: string; secret: boolean; roll: RollPayload };

/** How long a card waits for the roll it names to arrive. */
const ARRIVE_MS = 1500;
/** Whatever happens to the animation, a result is never hidden for longer than this. */
const LONGEST_MS = 12000;

/**
 * Between the results that arrive from the server and the dice on the screen. While the dice of a roll are
 * moving its result is "held": the log, the sheet and the attack card wait for them to stop. With nobody
 * playing (the animation is off, or this page has no dice) nothing is ever held.
 */
export class RollStage {
  private player: ((roll: StagedRoll) => void) | null = null;
  private held = new Map<string, ReturnType<typeof setTimeout>>();
  private known = new Set<string>();
  private listeners = new Set<() => void>();

  /** Starts sending rolls to `player`. Returns the function that stops it and shows everything that was held. */
  attach(player: (roll: StagedRoll) => void): () => void {
    this.player = player;
    return () => {
      if (this.player !== player) return;
      this.player = null;
      for (const id of [...this.held.keys()]) this.reveal(id);
    };
  }

  /** A card arrived before the rolls it is made of: hold it until they do. */
  expect(ids: string[]): void {
    if (!this.player) return;
    for (const id of ids) if (!this.known.has(id) && !this.held.has(id)) this.hold(id, ARRIVE_MS);
  }

  /** A roll was just made. The same one comes twice, from the call and from Realtime: only the first counts. */
  announce(message: ChatMessage): void {
    if (message.kind !== 'roll' || !message.roll || this.known.has(message.id)) return;
    this.known.add(message.id);
    if (!this.player) return;
    this.hold(message.id, LONGEST_MS);
    this.player({
      id: message.id,
      userId: message.author_user_id,
      label: message.body,
      secret: message.visibility === 'gm',
      roll: message.roll,
    });
  }

  reveal(id: string): void {
    const timer = this.held.get(id);
    if (timer === undefined) return;
    clearTimeout(timer);
    this.held.delete(id);
    this.emit();
  }

  isHeld(id: string): boolean {
    return this.held.has(id);
  }

  /** Resolves when the results of these rolls may be seen: at once, if nothing holds them. */
  whenShown(ids: string[]): Promise<void> {
    if (!ids.some((id) => this.held.has(id))) return Promise.resolve();
    return new Promise((resolve) => {
      const stop = this.subscribe(() => {
        if (ids.some((id) => this.held.has(id))) return;
        stop();
        resolve();
      });
    });
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private hold(id: string, ms: number): void {
    const before = this.held.get(id);
    if (before !== undefined) clearTimeout(before);
    this.held.set(
      id,
      setTimeout(() => this.reveal(id), ms),
    );
    this.emit();
  }

  private emit(): void {
    for (const listener of [...this.listeners]) listener();
  }
}

/** One per page, like the browser's Supabase client: the hooks that receive rolls and the dice share it. */
export const rollStage = new RollStage();

/** The rolls an attack card is made of. */
export function cardRollIds(card: { attack_message_id: string | null; damage: unknown }): string[] {
  const parts = Array.isArray(card.damage) ? (card.damage as ({ message_id?: unknown } | null)[]) : [];
  return [card.attack_message_id, ...parts.map((p) => p?.message_id)].filter((id): id is string => typeof id === 'string');
}

/** True while the dice of any of these rolls are still moving. */
export function useRollsHeld(ids: string[]): boolean {
  const key = ids.join(' ');
  const read = useCallback(() => key !== '' && key.split(' ').some((id) => rollStage.isHeld(id)), [key]);
  return useSyncExternalStore(rollStage.subscribe, read, () => false);
}
