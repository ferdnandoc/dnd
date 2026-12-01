/**
 * Username rules. The database (choose_username / username_problem) is the source of
 * truth; this file mirrors it for live validation. Keep both in sync.
 */
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 24;
export const RESERVED_USERNAMES = ['admin', 'dm', 'gm', 'system', 'moderator', 'mestre', 'narrador', 'everyone', 'all'] as const;
export const USERNAME_EXAMPLES = ['Aria Stormwind', 'kobold_king', 'Zé-42'];

export type UsernameProblem = 'has_at_sign' | 'bad_chars' | 'reserved' | 'too_short' | 'too_long';

const ALLOWED = /^[A-Za-z0-9 _À-ÖØ-öø-ɏ-]*$/;

/** NFC, trim spaces, collapse runs of spaces (tabs and other whitespace are NOT spaces). */
export function normalizeUsername(input: string): string {
  return input.normalize('NFC').replace(/ {2,}/g, ' ').replace(/^ +| +$/g, '');
}

export const PROBLEM_MESSAGES: Record<UsernameProblem, string> = {
  has_at_sign: 'Usernames cannot contain @. Use a nickname, not your email.',
  bad_chars: 'Use only letters, numbers, spaces, hyphens and underscores.',
  reserved: 'That name is reserved. Pick a different one.',
  too_short: `Username must be at least ${USERNAME_MIN} characters. Add a few more.`,
  too_long: `Username must be at most ${USERNAME_MAX} characters. Shorten it.`,
};

export type UsernameResult =
  | { ok: true; name: string }
  | { ok: false; code: UsernameProblem; message: string };

export function validateUsername(input: string): UsernameResult {
  const name = normalizeUsername(input);
  const fail = (code: UsernameProblem): UsernameResult => ({ ok: false, code, message: PROBLEM_MESSAGES[code] });
  if (name.includes('@')) return fail('has_at_sign');
  if (!ALLOWED.test(name)) return fail('bad_chars');
  if ((RESERVED_USERNAMES as readonly string[]).includes(name.toLowerCase())) return fail('reserved');
  if (name.length < USERNAME_MIN) return fail('too_short');
  if (name.length > USERNAME_MAX) return fail('too_long');
  return { ok: true, name };
}

/** Translates a PostgREST error from choose_username into a message for the user. */
export function usernameErrorFromRpc(error: { message?: string; hint?: string | null }): string {
  const message = error.message ?? '';
  if (message.includes('username_taken')) return 'That username is taken. Try another one, for example add a number.';
  if (message.includes('username_reserved')) return PROBLEM_MESSAGES.reserved;
  if (message.includes('invalid_username')) {
    const hint = (error.hint ?? '') as UsernameProblem;
    return PROBLEM_MESSAGES[hint] ?? 'That username is not valid. Use 3 to 24 letters, numbers, spaces, hyphens or underscores.';
  }
  if (message.includes('invite_required')) return 'Your invite was removed. Ask the game master if this is a mistake.';
  return 'Could not save your username. Try again.';
}
