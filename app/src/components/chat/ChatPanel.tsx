'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { parseChatInput, type ChatMember } from '@/lib/chat';
import { useCompendiumBridge } from '@/components/compendium/CompendiumBridge';
import { useCampaignChat } from '@/lib/useCampaignChat';
import { useCombatAttacks } from '@/lib/useCombatAttacks';
import { useDice } from '@/components/dice/DiceProvider';
import { rollStage } from '@/lib/dice3d/rollStage';
import { createClient } from '@/lib/supabase/client';
import { AttackCardView } from '@/components/vtt/combat/AttackCard';
import { AttackCardGmControls, useWeaponSources } from '@/components/vtt/combat/AttackPanels';
import { useBridgedEncounter } from '@/components/vtt/combat/EncounterBridge';
import type { AttackCardRow } from '@/lib/useCombatAttacks';
import type { useEncounter } from '@/lib/useEncounter';
import { ConfirmInline } from '@/components/ui/ConfirmInline';
import { ChatMessageRow } from './ChatMessageRow';

const DICE = [4, 6, 8, 10, 12, 20, 100];
const STORAGE_KEY = 'chat-open';

/** An attack card in the Table log with the GM's controls under it: the same ones as in the Combat section. */
function GmAttackCard({ card, campaignId, encounter }: { card: AttackCardRow; campaignId: string; encounter: ReturnType<typeof useEncounter> }) {
  // The weapon flags are only needed while the card is waiting for its confirmation.
  const sources = useWeaponSources(encounter, true, card.resolved_at ? [] : [card]);
  return (
    <AttackCardView card={card} campaignId={campaignId} isDm>
      <AttackCardGmControls encounter={encounter} card={card} source={sources[card.id]} />
    </AttackCardView>
  );
}

export function ChatPanel({
  campaignId,
  userId,
  isDm,
  members,
  onDockChange,
}: {
  campaignId: string;
  userId: string;
  isDm: boolean;
  members: ChatMember[];
  /** Reports whether the panel currently takes a column on the right (xl+ and open). */
  onDockChange?: (docked: boolean) => void;
}) {
  const { messages, status, hasMore, loadError, loadOlder, send, clear } = useCampaignChat(campaignId, userId);
  const bridge = useCompendiumBridge();
  const setDiceMembers = useDice()?.setMembers;
  useEffect(() => setDiceMembers?.(members), [setDiceMembers, members]);
  // Without a map open the cards are read-only here and no resolution data is loaded. On the map the GM
  // gets the confirmation controls too, driven by the map's own encounter state (the bridge).
  const supabase = useMemo(() => createClient(), []);
  const attacks = useCombatAttacks({ supabase, campaignId, isDm, withResolutions: false });
  const bridged = useBridgedEncounter();
  const gmEncounter = isDm ? bridged : null;
  // A card of the current fight is read from the map's state (so a confirmation there shows here at once);
  // older cards of the campaign come from this panel's own list, read-only.
  const attackCards = useMemo(() => {
    if (!gmEncounter) return attacks.cards;
    const live = new Map(gmEncounter.attacks.cards.map((c) => [c.id, c]));
    return attacks.cards.map((c) => live.get(c.id) ?? c);
  }, [gmEncounter, attacks.cards]);
  const liveIds = useMemo(() => new Set(gmEncounter?.attacks.cards.map((c) => c.id)), [gmEncounter]);
  const items = useMemo(() => {
    const all = [
      ...messages.map((m) => ({ at: m.created_at, order: 0, id: m.id, message: m, card: null })),
      ...attackCards.map((c) => ({ at: c.created_at, order: 1, id: c.id, message: null, card: c })),
    ];
    return all.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.order - b.order || (a.id < b.id ? -1 : 1)));
  }, [messages, attackCards]);
  const [open, setOpen] = useState(true);
  // False until mounted: below xl the drawer must start closed, but the server
  // cannot know the screen size, so it stays hidden by CSS (not flashed) until
  // the first client effect has decided.
  const [ready, setReady] = useState(false);
  const [isXl, setIsLg] = useState(true);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);
  const registerSender = bridge?.registerSender;
  const openInPanel = bridge?.open;

  // The compendium panel of the map sends its entry links through this connection.
  useEffect(() => registerSender?.((body) => send({ kind: 'message', body })), [registerSender, send]);

  // A link in the log opens the entry in the map's panel; the narrow-screen drawer gets out of the way.
  const openEntry = useCallback(
    (kind: string, slug: string) => {
      openInPanel?.(kind, slug);
      if (!isXl) setOpen(false);
    },
    [openInPanel, isXl],
  );
  const atBottomRef = useRef(true);
  const sendingRef = useRef(false);

  // Read after mount so server and first client render agree (default open).
  // xl and up: a docked sidebar that remembers its state. Below xl: an overlay
  // drawer that starts closed and never touches the saved preference.
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1280px)');
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(STORAGE_KEY);
    } catch {
      // storage unavailable: keep default
    }
    setIsLg(mq.matches);
    setOpen(mq.matches ? stored !== 'false' : false);
    setReady(true);
    const onChange = (e: MediaQueryListEvent) => {
      setIsLg(e.matches);
      if (!e.matches) setOpen(false);
      else {
        try {
          setOpen(localStorage.getItem(STORAGE_KEY) !== 'false');
        } catch {
          setOpen(true);
        }
      }
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    onDockChange?.(!ready || (isXl && open));
  }, [ready, isXl, open, onDockChange]);

  function toggle() {
    const next = !open;
    setOpen(next);
    if (!isXl) return;
    try {
      localStorage.setItem(STORAGE_KEY, String(next));
    } catch {
      // ignore
    }
  }

  useLayoutEffect(() => {
    const el = listRef.current;
    if (el && atBottomRef.current) el.scrollTop = el.scrollHeight;
  }, [items, open]);

  // A result that shows when its dice stop makes the log taller.
  useEffect(
    () =>
      rollStage.subscribe(() =>
        requestAnimationFrame(() => {
          const el = listRef.current;
          if (el && atBottomRef.current) el.scrollTop = el.scrollHeight;
        }),
      ),
    [],
  );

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
    setConfirmClear(false);
    const result = await clear();
    if (!result.error) await attacks.clearCards();
    setError(result.error);
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-label="Open table log"
        className={`fixed bottom-3 right-3 z-30 min-h-11 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-300 hover:bg-zinc-800 xl:bottom-auto xl:top-3 xl:min-h-0 ${ready ? '' : 'max-xl:hidden'}`}
      >
        Table log
      </button>
    );
  }

  const statusLabel = status === 'live' ? 'Live' : status === 'reconnecting' ? 'Reconnecting...' : 'Connecting...';

  return (
    <>
      {/* Below xl the panel is an overlay drawer: tapping the dimmed page closes it. */}
      <div
        className={`fixed inset-0 z-30 bg-black/60 xl:hidden ${ready ? '' : 'max-xl:hidden'}`}
        onClick={toggle}
        aria-hidden
      />
      <aside
        className={`fixed right-0 top-0 z-40 flex h-dvh w-full max-w-sm flex-col border-l border-zinc-800 bg-zinc-950 xl:z-30 xl:h-dvh xl:w-80 xl:max-w-none ${ready ? '' : 'max-xl:hidden'}`}
      >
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
            {isDm && !confirmClear && (
              <button type="button" onClick={() => setConfirmClear(true)} className="text-xs text-zinc-500 hover:text-red-400">
                Clear log
              </button>
            )}
            <button
              type="button"
              onClick={toggle}
              aria-label="Close table log"
              className="flex h-11 w-11 items-center justify-center rounded text-xl text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200 xl:h-auto xl:w-auto xl:px-1.5 xl:text-base xl:text-zinc-500"
            >
              ✕
            </button>
          </div>
        </header>
        {isDm && confirmClear && (
          <ConfirmInline
            message="Clear the whole log for everyone?"
            confirmLabel="Clear log"
            onConfirm={() => void onClear()}
            onCancel={() => setConfirmClear(false)}
            className="m-2"
          />
        )}

        <ul ref={listRef} onScroll={onScroll} className="flex-1 divide-y divide-zinc-900 overflow-y-auto">
          {loadError && (
            <li role="alert" className="px-3 py-2 text-xs text-red-400">
              {loadError}
            </li>
          )}
          {hasMore && (
            <li className="px-3 py-2 text-center">
              <button
                type="button"
                onClick={() => void loadOlder()}
                className="text-xs text-zinc-400 hover:text-zinc-200"
              >
                Load older
              </button>
            </li>
          )}
          {items.map((it) =>
            it.message ? (
              <ChatMessageRow key={it.id} message={it.message} members={members} userId={userId} onOpenEntry={openInPanel ? openEntry : undefined} />
            ) : (
              <li key={it.id} className="px-3 py-2">
                {gmEncounter && liveIds.has(it.card!.id) ? (
                  <GmAttackCard card={it.card!} campaignId={campaignId} encounter={gmEncounter} />
                ) : (
                  <AttackCardView card={it.card!} campaignId={campaignId} isDm={isDm} />
                )}
              </li>
            ),
          )}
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
    </>
  );
}
