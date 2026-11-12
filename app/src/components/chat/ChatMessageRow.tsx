'use client';

import type { ChatMember } from '@/lib/chat';
import type { ChatMessage } from '@/lib/types';
import { RollResult } from './RollResult';

function nameOf(userId: string | null, members: ChatMember[]): string {
  return members.find((m) => m.user_id === userId)?.display_name ?? 'Former member';
}

export function ChatMessageRow({
  message,
  members,
  userId,
}: {
  message: ChatMessage;
  members: ChatMember[];
  userId: string;
}) {
  const time = new Date(message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  let tag: string | null = null;
  if (message.visibility === 'gm') tag = 'Secret roll';
  else if (message.visibility === 'whisper') {
    tag =
      message.author_user_id === userId
        ? `Whisper to ${nameOf(message.recipient_user_id, members)}`
        : `Whisper from ${nameOf(message.author_user_id, members)}`;
  }

  return (
    <li className="px-3 py-2 text-sm">
      <div className="flex items-baseline justify-between gap-2">
        <span className="truncate font-medium text-zinc-300">{nameOf(message.author_user_id, members)}</span>
        <span className="shrink-0 text-xs text-zinc-600">{time}</span>
      </div>
      {tag && <div className="text-xs italic text-amber-400">{tag}</div>}
      {message.kind === 'roll' && message.roll ? (
        <div className="mt-0.5">
          {message.body && <div className="text-xs text-zinc-400">{message.body}</div>}
          <RollResult roll={message.roll} />
        </div>
      ) : (
        <p className="mt-0.5 whitespace-pre-wrap break-words text-zinc-200">{message.body}</p>
      )}
    </li>
  );
}
