// Pure helpers for the one-click start of an adventure encounter (RPC start_adventure_encounter).

export const ACTIVE_ENCOUNTER_MESSAGE = 'This map already has an active encounter. End it first.';
export const START_FAILED_MESSAGE = 'Could not start this encounter. Try again.';

export type StartResult = { encounterId: string; skipped: number };

/** Reads the rows the RPC returns (one row: out_encounter_id, out_skipped_tokens). */
export function parseStartResult(data: unknown): StartResult | null {
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  if (typeof r.out_encounter_id !== 'string' || r.out_encounter_id === '') return null;
  const skipped = typeof r.out_skipped_tokens === 'number' && r.out_skipped_tokens > 0 ? Math.floor(r.out_skipped_tokens) : 0;
  return { encounterId: r.out_encounter_id, skipped };
}

/** Short, database-free message for a failed start. */
export function startErrorMessage(error: { message?: string } | null | undefined): string {
  const text = (error?.message ?? '').toLowerCase();
  if (text.includes('active encounter')) return ACTIVE_ENCOUNTER_MESSAGE;
  return START_FAILED_MESSAGE;
}

/** Inline warning when some listed tokens could not be found (deleted by the game master). Empty when none. */
export function skippedWarning(skipped: number): string {
  if (skipped <= 0) return '';
  return skipped === 1
    ? '1 token of this encounter was not found (deleted?) and was left out.'
    : `${skipped} tokens of this encounter were not found (deleted?) and were left out.`;
}
