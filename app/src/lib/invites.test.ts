import { describe, expect, it } from 'vitest';
import { INVITE_MESSAGES, loginButtonLabel, loginErrorFromCallback, normalizeInviteEmail } from '@/lib/invites';

describe('normalizeInviteEmail', () => {
  it('trims and lowercases', () => {
    expect(normalizeInviteEmail('  Fulano.Silva@Gmail.COM ')).toEqual({ ok: true, email: 'fulano.silva@gmail.com' });
  });
  it('rejects empty and malformed input', () => {
    for (const bad of ['', '   ', 'abc', 'a@b', 'a b@c.com', '@c.com', 'a@@c.com']) {
      expect(normalizeInviteEmail(bad).ok).toBe(false);
    }
  });
  it('rejects overlong emails', () => {
    expect(normalizeInviteEmail(`${'a'.repeat(250)}@x.com`).ok).toBe(false);
  });
});

describe('loginErrorFromCallback', () => {
  it('maps a refused signup to not-invited', () => {
    const p = new URLSearchParams(
      'error=server_error&error_code=unexpected_failure&error_description=Database+error+saving+new+user',
    );
    expect(loginErrorFromCallback(p)).toBe('not-invited');
    expect(loginErrorFromCallback(new URLSearchParams('error=server_error'))).toBe('auth');
    expect(loginErrorFromCallback(new URLSearchParams('error=server_error&error_description=Boom'))).toBe('auth');
  });
  it('maps other provider errors to a generic failure', () => {
    expect(loginErrorFromCallback(new URLSearchParams('error=access_denied'))).toBe('auth');
  });
  it('returns null when there is no error', () => {
    expect(loginErrorFromCallback(new URLSearchParams('code=abc'))).toBeNull();
  });
  it('has a message for every code', () => {
    expect(INVITE_MESSAGES.auth).toMatch(/did not finish/);
    expect(INVITE_MESSAGES['not-invited']).toBe(
      'This site is invite-only. Ask your game master to invite the Google email you just used, then sign in again.',
    );
    expect(INVITE_MESSAGES.revoked).toMatch(/removed/i);
  });
});

describe('loginButtonLabel', () => {
  it('names the next action for each state', () => {
    expect(loginButtonLabel(null)).toBe('Sign in with Google');
    expect(loginButtonLabel('not-invited')).toBe('Try another Google account');
    expect(loginButtonLabel('revoked')).toBe('Try another Google account');
    expect(loginButtonLabel('auth')).toBe('Try again');
  });
});
