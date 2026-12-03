// Pure helpers for the creator's "roll one" buttons and suggested names. No React, no Supabase.
// The name pools are our own short lists, grouped loosely by the kind of species, so a suggestion
// sounds right without copying any published table.

import type { PickOption } from '@/lib/characterOptions';

export type Rng = () => number;

/** A random option value, or null when the list is empty. `avoid` keeps a re-roll from repeating. */
export function pickRandomOption(options: PickOption[], rng: Rng = Math.random, avoid?: string): string | null {
  const pool = options.filter((o) => o.value.trim() !== '');
  if (pool.length === 0) return null;
  const others = avoid ? pool.filter((o) => o.value !== avoid) : pool;
  const from = others.length > 0 ? others : pool;
  return from[Math.min(from.length - 1, Math.floor(rng() * from.length))].value;
}

const POOLS: { match: RegExp; names: string[] }[] = [
  { match: /elf|eladrin/i, names: ['Aelar', 'Sylvara', 'Thalion', 'Miravel', 'Erevan', 'Liora', 'Faelar', 'Isilwen'] },
  { match: /dwarf|duergar/i, names: ['Borga', 'Thorin', 'Dagna', 'Brunhild', 'Kazrik', 'Hilda', 'Orsik', 'Vondal'] },
  { match: /halfling/i, names: ['Pip', 'Rosie', 'Corrin', 'Merric', 'Lidda', 'Tobias', 'Bree', 'Fennel'] },
  { match: /gnome/i, names: ['Nim', 'Zook', 'Bimpnottin', 'Orla', 'Fonkin', 'Tana', 'Wrenn', 'Dimble'] },
  { match: /dragonborn/i, names: ['Arjhan', 'Kriv', 'Sora', 'Balasar', 'Nala', 'Torinn', 'Rhogar', 'Daar'] },
  { match: /orc|goliath|half-orc/i, names: ['Grash', 'Ront', 'Shaka', 'Mara', 'Dench', 'Yurk', 'Ilra', 'Baggi'] },
  { match: /tiefling|aasimar/i, names: ['Zariel', 'Kallista', 'Mordai', 'Nemeia', 'Orianna', 'Rieta', 'Skamos', 'Ekemon'] },
];

const GENERIC = ['Aldric', 'Mirela', 'Tomas', 'Selene', 'Garrick', 'Ysolde', 'Bram', 'Odessa', 'Caden', 'Wren', 'Lucan', 'Maren'];

/** Up to `count` distinct suggested names for a species (any text), never repeating `avoid`. */
export function suggestNames(species: string, count = 4, rng: Rng = Math.random, avoid: string[] = []): string[] {
  const pool = POOLS.find((p) => p.match.test(species))?.names ?? GENERIC;
  const taken = new Set(avoid.map((n) => n.toLowerCase()));
  const free = pool.filter((n) => !taken.has(n.toLowerCase()));
  const out: string[] = [];
  const rest = [...free];
  while (out.length < count && rest.length > 0) {
    out.push(rest.splice(Math.min(rest.length - 1, Math.floor(rng() * rest.length)), 1)[0]);
  }
  return out;
}
