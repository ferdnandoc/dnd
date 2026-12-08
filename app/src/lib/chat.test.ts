import { describe, expect, it } from 'vitest';
import { mergeMessages, parseChatInput, type ChatMember } from '@/lib/chat';

const members: ChatMember[] = [
  { user_id: 'dm', display_name: 'Fernando', role: 'dm' },
  { user_id: 'ana', display_name: 'Ana', role: 'player' },
  { user_id: 'anaclara', display_name: 'Ana Clara', role: 'player' },
  { user_id: 'bruno', display_name: 'Bruno Lima', role: 'player' },
];
const parse = (input: string, self = 'bruno') => parseChatInput(input, members, self);
const d20 = { type: 'dice', sign: 1, count: 1, sides: 20, keep: null };

describe('parseChatInput', () => {
  it('treats plain text as a message', () => {
    expect(parse('  hello there  ')).toEqual({ kind: 'message', body: 'hello there' });
  });

  it.each(['/r 1d20', '/roll 1d20', '/R 1d20', '/ROLL 1d20'])('rolls publicly with %s', (input) => {
    expect(parse(input)).toEqual({ kind: 'roll', terms: [d20], label: '', visibility: 'public' });
  });

  it('rolls secretly with /gr and keeps the label', () => {
    expect(parse('/gr 1d20 # Perception')).toEqual({
      kind: 'roll', terms: [d20], label: 'Perception', visibility: 'gm',
    });
  });

  it('passes dice errors through', () => {
    expect(parse('/r 2d20kh3')).toEqual({ kind: 'error', error: 'Cannot keep more dice than are rolled.' });
    expect(parse('/r')).toEqual({ kind: 'error', error: 'Type a roll, like 1d20+5.' });
  });

  it('whispers to the longest matching name', () => {
    expect(parse('/w Ana Clara oi')).toEqual({ kind: 'whisper', recipientUserId: 'anaclara', body: 'oi' });
    expect(parse('/w ana oi')).toEqual({ kind: 'whisper', recipientUserId: 'ana', body: 'oi' });
    expect(parse('/w ana clara, tudo bem?')).toEqual({ kind: 'whisper', recipientUserId: 'ana', body: 'clara, tudo bem?' });
  });

  it('whispers by unique first name', () => {
    expect(parse('/w fernando psst', 'ana')).toEqual({ kind: 'whisper', recipientUserId: 'dm', body: 'psst' });
    expect(parse('/w bruno psst', 'ana')).toEqual({ kind: 'whisper', recipientUserId: 'bruno', body: 'psst' });
  });

  it.each([
    ['', 'Type a message or a roll.'],
    ['   ', 'Type a message or a roll.'],
    ['x'.repeat(2001), 'Message is too long (max 2000 characters).'],
    ['/w ana ' + 'x'.repeat(2001), 'Message is too long (max 2000 characters).'],
    ['/foo bar', 'Unknown command. Try /r, /gr or /w.'],
    ['/', 'Unknown command. Try /r, /gr or /w.'],
    ['/w zed hi', 'No member matches that name.'],
    ['/w', 'No member matches that name.'],
    ['/w bruno hi', 'You cannot whisper to yourself.'],
    ['/w Ana Clara', 'Whisper needs a message.'],
  ])('rejects %j', (input, error) => {
    expect(parse(input)).toEqual({ kind: 'error', error });
  });

  it('accepts a message of exactly 2000 characters', () => {
    expect(parse('x'.repeat(2000))).toEqual({ kind: 'message', body: 'x'.repeat(2000) });
  });
});

describe('mergeMessages', () => {
  const m = (id: string, created_at: string) => ({ id, created_at });

  it('drops duplicates by id and sorts by time', () => {
    const merged = mergeMessages(
      [m('b', '2026-01-01T00:00:02Z'), m('a', '2026-01-01T00:00:01Z')],
      [m('b', '2026-01-01T00:00:02Z'), m('c', '2026-01-01T00:00:03Z')],
    );
    expect(merged.map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });

  it('breaks timestamp ties by id', () => {
    const t = '2026-01-01T00:00:00Z';
    expect(mergeMessages([m('z', t)], [m('y', t)]).map((x) => x.id)).toEqual(['y', 'z']);
  });

  it('replaces the stored row with the incoming one for the same id (an UPDATE), keeping the order', () => {
    const row = (id: string, created_at: string, visibility: string) => ({ id, created_at, visibility });
    const merged = mergeMessages(
      [row('a', '2026-01-01T00:00:01Z', 'public'), row('b', '2026-01-01T00:00:02Z', 'gm'), row('c', '2026-01-01T00:00:03Z', 'public')],
      [row('b', '2026-01-01T00:00:02Z', 'public')],
    );
    expect(merged.map((x) => `${x.id}:${x.visibility}`)).toEqual(['a:public', 'b:public', 'c:public']);
  });
});
