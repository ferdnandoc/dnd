'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { parseChatInput, type ChatMember } from '@/lib/chat';
import { useCampaignChat } from '@/lib/useCampaignChat';
import { ChatMessageRow } from './ChatMessageRow';

const DICE = [4, 6, 8, 10, 12, 20, 100];
const STORAGE_KEY = 'chat-open';

export function ChatPanel({
  campaignId,
  userId,
  isDm,
  members,
}: {
  campaignId: string;
  userId: string;
  isDm: boolean;
  members: ChatMember[];
}) {
  const { messages, status, hasMore, loadError, loadOlder, send, clear } = useCampaignChat(campaignId, userId);
  const [open, setOpen] = useState(true);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const atBottomRef = useRef(true);
  const sendingRef = useRef(false);

  // Read after mount so server and first client render agree (default open).
  useEffect(() => {
    try {
      if (localStorage.getItem(STORAGE_KEY) === 'false') setOpen(false);
    } catch {
      // storage unavailable: keep default
    }
  }, []);

  function toggle() {
    const next = !open;
    setOpen(next);
    try {
      localStorage.setItem(STORAGE_KEY, String(next));
    } catch {
      // ignore
    }
  }

  useLayoutEffect(() => {
    const el = listRef.current;
    if (el && atBottomRef.current) el.scrollTop = el.scrollHeight;
  }, [messages, open]);

  function onScroll() {
    const el = listRef.current;
    if (el) atBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
  }

  async function submit() {
    const command = parseChatInput(text, members, userId);
    if (command.kind === 'error') {
      setError(command.error);
      return;
    }
    if (sendingRef.current) return;
    sendingRef.current = true;
    atBottomRef.current = true;
    const result = await send(command).finally(() => {
      sendingRef.current = false;
    });
    if (result.error) {
      setError(result.error);
      return;
    }
    setText('');
    setError(null);
  }

  async function rollDie(sides: number) {
    atBottomRef.current = true;
    const result = await send({
      kind: 'roll',
      terms: [{ type: 'dice', sign: 1, count: 1, sides, keep: null }],
      label: '',
      visibility: 'public',
    });
    setError(result.error);
  }

  async function onClear() {
    if (!window.confirm('Clear the whole log for everyone?')) return;
    const result = await clear();
    setError(result.error);
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-label="Open table log"
        className="fixed right-3 top-3 z-30 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-300 hover:bg-zinc-800"
      >
        Table log
      </button>
    );
  }

  const statusLabel = status === 'live' ? 'Live' : status === 'reconnecting' ? 'Reconnecting...' : 'Connecting...';

  return (
    <aside className="fixed right-0 top-0 z-30 flex h-screen w-80 flex-col border-l border-zinc-800 bg-zinc-950">
      <header className="flex items-center justify-between gap-2 border-b border-zinc-800 px-3 py-2">
        <div>
          <h2 className="text-sm font-medium text-zinc-200">Table log</h2>
          <div className="flex items-center gap-1.5 text-xs text-zinc-500">
            <span
              className={`h-1.5 w-1.5 rounded-full ${status === 'live' ? 'bg-emerald-500' : 'bg-zinc-600'}`}
              aria-hidden
            />
            {statusLabel}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isDm && (
            <button type="button" onClick={onClear} className="text-xs text-zinc-500 hover:text-red-400">
              Clear log
            </button>
          )}
          <button
            type="button"
            onClick={toggle}
            aria-label="Close table log"
            className="rounded px-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
          >
            ✕
          </button>
        </div>
      </header>

      <ul ref={listRef} onScroll={onScroll} className="flex-1 divide-y divide-zinc-900 overflow-y-auto">
        {loadError && (
          <li role="alert" className="px-3 py-2 text-xs text-red-400">
            {loadError}
          </li>
        )}
        {hasMore && (
          <li className="px-3 py-2 text-center">
            <button type="button" onClick={() => void loadOlder()} className="text-xs text-zinc-400 hover:text-zinc-200">
              Load older
            </button>
          </li>
        )}
        {messages.map((m) => (
          <ChatMessageRow key={m.id} message={m} members={members} userId={userId} />
        ))}
      </ul>

      <div className="border-t border-zinc-800 p-2">
        <div className="mb-2 flex flex-wrap gap-1">
          {DICE.map((sides) => (
            <button
              key={sides}
              type="button"
              onClick={() => void rollDie(sides)}
              className="rounded border border-zinc-700 px-2 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
            >
              d{sides}
            </button>
          ))}
        </div>
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void submit();
            }
          }}
          aria-label="Chat message"
          placeholder="Message, /r 1d20+5, /gr 1d20, /w name text"
          className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-sm text-zinc-100 placeholder:text-zinc-600"
        />
        {error && (
          <p role="alert" className="mt-1 text-xs text-red-400">
            {error}
          </p>
        )}
      </div>
    </aside>
  );
}
