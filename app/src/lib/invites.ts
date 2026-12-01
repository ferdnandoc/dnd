/** Pure helpers for the invite-only flow (login errors, invite email validation). */

export type LoginErrorCode = 'not-invited' | 'revoked' | 'auth';

export const INVITE_MESSAGES: Record<LoginErrorCode, string> = {
  'not-invited': 'This site is invite-only. Ask the game master to invite your Google email.',
  revoked: 'Your invite was removed, so you were signed out. Ask the game master if this is a mistake.',
  auth: 'Could not sign in. Try again.',
};

export function isLoginErrorCode(value: string | null | undefined): value is LoginErrorCode {
  return value === 'not-invited' || value === 'revoked' || value === 'auth';
}

type EmailResult = { ok: true; email: string } | { ok: false; error: string };

/** Mirrors the site_invites check constraint: lowercase, trimmed, basic shape, at most 254 chars. */
export function normalizeInviteEmail(input: string): EmailResult {
  const email = input.trim().toLowerCase();
  if (!email) return { ok: false, error: 'Type an email address.' };
  if (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return { ok: false, error: 'That does not look like a valid email address.' };
  }
  return { ok: true, email };
}

/**
 * Supabase reports a refused signup (our database gate raising an exception) as
 * error=server_error with "Database error saving new user" on the auth callback.
 * Any other failure maps to the generic message.
 */
export function loginErrorFromCallback(params: URLSearchParams): LoginErrorCode | null {
  const error = params.get('error');
  if (!error) return null;
  const description = (params.get('error_description') ?? '').toLowerCase();
  if (error === 'server_error' && description.includes('database error saving new user')) return 'not-invited';
  return 'auth';
}
