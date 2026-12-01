import { describe, expect, it } from 'vitest';
import { USERNAME_MAX, USERNAME_MIN, normalizeUsername, usernameErrorFromRpc, validateUsername } from './username';

describe('normalizeUsername', () => {
  it('trims, collapses spaces and applies NFC', () => {
    expect(normalizeUsername('  Ana    Souza  ')).toBe('Ana Souza');
    expect(normalizeUsername('José')).toBe('José');
  });
  it('does not treat tabs as spaces', () => {
    expect(normalizeUsername('a\tb')).toBe('a\tb');
  });
});

describe('validateUsername', () => {
  const code = (s: string) => {
    const r = validateUsername(s);
    return r.ok ? null : r.code;
  };
  it('accepts the boundaries', () => {
    expect(validateUsername('abc')).toEqual({ ok: true, name: 'abc' });
    expect(code('a'.repeat(USERNAME_MAX))).toBeNull();
    expect(USERNAME_MIN).toBe(3);
  });
  it('accepts accents, digits, space, hyphen, underscore', () => {
    expect(code('Zé-Ñandu_42 ão')).toBeNull();
  });
  it('rejects too short and too long', () => {
    expect(code('ab')).toBe('too_short');
    expect(code('')).toBe('too_short');
    expect(code('   ')).toBe('too_short');
    expect(code('a'.repeat(25))).toBe('too_long');
  });
  it('rejects @ before anything else', () => {
    expect(code('me@mail.com')).toBe('has_at_sign');
    expect(code('a@')).toBe('has_at_sign');
  });
  it('rejects other characters', () => {
    expect(code('bad.name')).toBe('bad_chars');
    expect(code('emoji\u{1F600}x')).toBe('bad_chars');
    expect(code('a×b')).toBe('bad_chars');
    expect(code('tab\tx')).toBe('bad_chars');
  });
  it('rejects reserved names, case-insensitively, including short ones', () => {
    for (const n of ['admin', 'DM', 'gm', 'System', 'moderator', 'mestre', 'narrador', 'everyone', 'ALL']) {
      expect(code(n)).toBe('reserved');
    }
    expect(code('admin2')).toBeNull();
  });
  it('normalizes before validating', () => {
    expect(validateUsername('  Rolf   the  Bold ')).toEqual({ ok: true, name: 'Rolf the Bold' });
  });
  it('gives actionable messages', () => {
    const e = validateUsername('x@y.com');
    expect(e.ok).toBe(false);
    if (!e.ok) expect(e.message).toMatch(/nickname/i);
  });
});

describe('usernameErrorFromRpc', () => {
  it('maps stable codes', () => {
    expect(usernameErrorFromRpc({ message: 'username_taken' })).toMatch(/taken/i);
    expect(usernameErrorFromRpc({ message: 'username_reserved' })).toMatch(/reserved/i);
    expect(usernameErrorFromRpc({ message: 'invalid_username', hint: 'bad_chars' })).toMatch(/letters/i);
    expect(usernameErrorFromRpc({ message: 'invite_required' })).toMatch(/invite/i);
  });
  it('falls back to a generic message', () => {
    expect(usernameErrorFromRpc({ message: 'boom' })).toMatch(/try again/i);
  });
});
