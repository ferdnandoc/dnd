// Pure pieces of the safety kit: the lists of lines and veils, and what the pause shows on a screen.

/** Same limit as the database. */
export const SAFETY_TEXT_MAX = 4000;

/** One item per line, without list marks, blanks or repeats. */
export function safetyItems(text: string): string[] {
  const seen = new Set<string>();
  return text.split('\n').flatMap((line) => {
    const item = line.replace(/^\s*(?:[-*•]\s+)?/, '').trim();
    const key = item.toLowerCase();
    if (!item || seen.has(key)) return [];
    seen.add(key);
    return [item];
  });
}

/**
 * The notice covers the screen until this person closes it; the game stays paused. A new request while
 * paused has a new time, so it covers the screen again.
 */
export function showsPauseNotice(pausedAt: string | null, closedAt: string | null): boolean {
  return pausedAt !== null && pausedAt !== closedAt;
}
