import { parseDiceExpression, type Term } from '@/lib/dice';

export const MAX_MESSAGE_LENGTH = 2000;

export type ChatMember = { user_id: string; display_name: string; role: 'dm' | 'player' };

export type ChatCommand =
  | { kind: 'message'; body: string }
  | { kind: 'roll'; terms: Term[]; label: string; visibility: 'public' | 'gm' }
  | { kind: 'whisper'; recipientUserId: string; body: string }
  | { kind: 'error'; error: string };

const ERR_EMPTY = 'Type a message or a roll.';
const ERR_TOO_LONG = `Message is too long (max ${MAX_MESSAGE_LENGTH} characters).`;
const ERR_UNKNOWN = 'Unknown command. Try /r, /gr or /w.';
const ERR_NO_MEMBER = 'No member matches that name.';
const ERR_SELF = 'You cannot whisper to yourself.';
const ERR_NO_BODY = 'Whisper needs a message.';

function error(message: string): ChatCommand {
  return { kind: 'error', error: message };
}

function roll(args: string, visibility: 'public' | 'gm'): ChatCommand {
  const result = parseDiceExpression(args);
  if (!result.ok) return error(result.error);
  return { kind: 'roll', terms: result.terms, label: result.label, visibility };
}

// Longest full display name wins; otherwise a first word that is the first name of exactly one member.
function findRecipient(rest: string, members: ChatMember[]): { member: ChatMember; body: string } | null {
  const lower = rest.toLowerCase();
  let best: ChatMember | null = null;
  for (const member of members) {
    const name = member.display_name.toLowerCase();
    if (name === '' || !lower.startsWith(name)) continue;
    if (lower.length > name.length && !/\s/.test(lower[name.length])) continue;
    if (!best || name.length > best.display_name.length) best = member;
  }
  if (best) return { member: best, body: rest.slice(best.display_name.length).trim() };

  const firstWord = lower.split(/\s+/)[0];
  if (firstWord === '') return null;
  const matches = members.filter((m) => m.display_name.toLowerCase().split(/\s+/)[0] === firstWord);
  if (matches.length !== 1) return null;
  return { member: matches[0], body: rest.slice(firstWord.length).trim() };
}

function whisper(rest: string, members: ChatMember[], selfUserId: string): ChatCommand {
  const found = findRecipient(rest, members);
  if (!found) return error(ERR_NO_MEMBER);
  if (found.member.user_id === selfUserId) return error(ERR_SELF);
  if (found.body === '') return error(ERR_NO_BODY);
  if (found.body.length > MAX_MESSAGE_LENGTH) return error(ERR_TOO_LONG);
  return { kind: 'whisper', recipientUserId: found.member.user_id, body: found.body };
}

export function parseChatInput(input: string, members: ChatMember[], selfUserId: string): ChatCommand {
  const text = input.trim();
  if (text === '') return error(ERR_EMPTY);

  if (!text.startsWith('/')) {
    if (text.length > MAX_MESSAGE_LENGTH) return error(ERR_TOO_LONG);
    return { kind: 'message', body: text };
  }

  const space = text.search(/\s/);
  const command = (space === -1 ? text : text.slice(0, space)).toLowerCase();
  const rest = space === -1 ? '' : text.slice(space + 1).trim();

  switch (command) {
    case '/r':
    case '/roll':
      return roll(rest, 'public');
    case '/gr':
      return roll(rest, 'gm');
    case '/w':
      return whisper(rest, members, selfUserId);
    default:
      return error(ERR_UNKNOWN);
  }
}

// Merges lists without repeating ids, ordered by created_at ascending (ties broken by id).
export function mergeMessages<T extends { id: string; created_at: string }>(existing: T[], incoming: T[]): T[] {
  const byId = new Map<string, T>();
  for (const item of [...existing, ...incoming]) byId.set(item.id, item);
  return [...byId.values()].sort((a, b) =>
    a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
  );
}
