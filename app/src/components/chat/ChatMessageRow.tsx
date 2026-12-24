'use client';

import type { ChatMember } from '@/lib/chat';
import { GM_ROLL_TAG } from '@/lib/combatFlow';
import { splitChatLinks } from '@/lib/compendium/chatLinks';
import { useRollsHeld } from '@/lib/dice3d/rollStage';
import type { ChatMessage } from '@/lib/types';
import { RollResult } from './RollResult';

function nameOf(userId: string | null, members: ChatMember[]): string {
  return members.find((m) => m.user_id === userId)?.display_name ?? 'Former member';
}

export function ChatMessageRow({
  message,
  members,
  userId,
  onOpenEntry,
}: {
  message: ChatMessage;
  members: ChatMember[];
  userId: string;
  /** Opens a `[[kind:slug|Name]]` link; without it the link shows as plain text. */
  onOpenEntry?: (kind: string, slug: string) => void;
}) {
  const rolling = useRollsHeld(message.kind === 'roll' ? [message.id] : []);
  const time = new Date(message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  let tag: string | null = null;
  if (message.visibility === 'gm') tag = GM_ROLL_TAG;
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
        <span className="shrink-0 text-xs text-zinc-400">{time}</span>
      </div>
      {tag && <div className={`text-xs italic ${message.visibility === 'gm' ? 'text-ember' : 'text-mist'}`}>{tag}</div>}
      {message.kind === 'roll' && message.roll ? (
        <div className="mt-0.5">
          {message.body && <div className="text-xs text-zinc-400">{message.body}</div>}
          {rolling ? <p className="text-aux text-zinc-400">Rolling...</p> : <RollResult roll={message.roll} />}
        </div>
      ) : (
        <p className="mt-0.5 whitespace-pre-wrap break-words text-zinc-200">
          {splitChatLinks(message.body).map((part, i) =>
            part.t === 'text' ? (
              part.v
            ) : onOpenEntry ? (
              <button
                key={i}
                type="button"
                onClick={() => onOpenEntry(part.kind, part.slug)}
                className="rounded font-medium text-indigo-300 underline decoration-dotted hover:text-indigo-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
              >
                {part.label}
              </button>
            ) : (
              <span key={i} className="font-medium text-indigo-300">
                {part.label}
              </span>
            ),
          )}
        </p>
      )}
    </li>
  );
}
