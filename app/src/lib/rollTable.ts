// Rollable tables: weighted random entries, picked in the browser.

export type TableEntry = { weight: number; text: string };

/** Reads the jsonb defensively: weight 1..1000, text 1..200 characters, at most 200 entries. */
export function parseEntries(raw: unknown): TableEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: TableEntry[] = [];
  for (const e of raw) {
    if (!e || typeof e !== 'object') continue;
    const o = e as Record<string, unknown>;
    if (typeof o.text !== 'string' || o.text.trim() === '') continue;
    const weight = Math.floor(Number(o.weight ?? 1));
    out.push({ weight: Number.isFinite(weight) ? Math.min(1000, Math.max(1, weight)) : 1, text: o.text.trim().slice(0, 200) });
  }
  return out.slice(0, 200);
}

/** One entry per line, "3: Wolves" gives weight 3. Lines without a number weigh 1. */
export function parseTableText(text: string): TableEntry[] {
  return parseEntries(
    text.split('\n').map((line) => {
      const m = /^\s*(\d{1,4})\s*[:|-]\s*(.+)$/.exec(line);
      return m ? { weight: Number(m[1]), text: m[2] } : { weight: 1, text: line };
    }),
  );
}

export function entriesToText(entries: TableEntry[]): string {
  return entries.map((e) => (e.weight === 1 ? e.text : `${e.weight}: ${e.text}`)).join('\n');
}

/** Picks one entry by weight. Null for an empty table. rng is in [0, 1). */
export function rollTable(entries: TableEntry[], rng: () => number): TableEntry | null {
  const total = entries.reduce((n, e) => n + e.weight, 0);
  if (total <= 0) return null;
  let r = rng() * total;
  for (const e of entries) {
    r -= e.weight;
    if (r < 0) return e;
  }
  return entries[entries.length - 1];
}
