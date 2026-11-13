const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

// Keys whose value in form differs from the baseline (compared by JSON.stringify).
export function diffForm<T extends Record<string, unknown>>(baseline: T, form: T): Partial<T> {
  const out: Partial<T> = {};
  for (const key of Object.keys(form) as (keyof T & string)[]) {
    if (!same(baseline[key], form[key])) out[key] = form[key];
  }
  return out;
}

// Applies a fresh remote row: untouched keys take the remote value in both baseline and
// form; keys the user changed keep the user's value in form and only update the baseline.
export function rebaseForm<T extends Record<string, unknown>>(
  baseline: T,
  form: T,
  incoming: Partial<T>,
): { baseline: T; form: T } {
  const nextBaseline = { ...baseline };
  const nextForm = { ...form };
  for (const key of Object.keys(incoming) as (keyof T & string)[]) {
    if (!(key in baseline)) continue;
    const value = incoming[key] as T[keyof T & string];
    const dirty = !same(baseline[key], form[key]);
    nextBaseline[key] = value;
    if (!dirty) nextForm[key] = value;
  }
  return { baseline: nextBaseline, form: nextForm };
}

// Returns the next draft text and the committed value, or null when the keystroke is rejected.
// `value: null` means "do not change the form state yet".
export function parseIntDraft(
  text: string,
  opts: { min: number; max: number },
): { draft: string; value: number | null } | null {
  if (text === '') return { draft: '', value: null };
  if (text === '-') return opts.min < 0 ? { draft: '-', value: null } : null;
  if (!/^-?\d+$/.test(text)) return null;
  const n = Number.parseInt(text, 10);
  return { draft: text, value: Math.min(opts.max, Math.max(opts.min, n)) };
}
