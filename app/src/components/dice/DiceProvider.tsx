'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ChatMember } from '@/lib/chat';
import { GM_ROLL_TAG } from '@/lib/combatFlow';
import { MAX_DICE, planDice, type PlannedDie } from '@/lib/dice3d/plan';
import { diceAreOn, readDicePrefs, writeDicePrefs, type DicePrefs } from '@/lib/dice3d/prefs';
import { rollStage, type StagedRoll } from '@/lib/dice3d/rollStage';
import { DEFAULT_DICE_STYLE, diceStyle } from '@/lib/dice3d/styles';
import { createClient } from '@/lib/supabase/client';
import type { DiceScene } from './diceScene';

/** The attack roll and its damage come one right after the other: this wait puts them in one throw. */
const GATHER_MS = 80;
/** If the 3D code is not here by then, the result shows without it. */
const LOAD_MS = 2500;
/** How long the dice stay after they stop; less when another roll waits. */
const STAY_MS = 2600;
const STAY_BUSY_MS = 900;
const CAPTION_ROLLS = 4;

type Caption = { id: string; who: string; text: string; total: number | null; secret: boolean; tone: 'best' | 'worst' | null };

type DiceValue = {
  on: boolean;
  style: string;
  setOn: (on: boolean) => void;
  setStyle: (id: string) => void;
  /** Throws one die of each kind on this screen only. */
  tryOut: () => void;
  /** This device cannot draw in 3D. */
  failed: boolean;
  setMembers: (members: ChatMember[]) => void;
  claimControl: () => () => void;
  floats: boolean;
};

const Context = createContext<DiceValue | null>(null);
export const useDice = () => useContext(Context);

function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const NARROWEST = 320;

/**
 * Where the dice fall: on the map, when enough of it is in sight, or on the whole page. On a narrow screen the
 * log covers the map, so there it is always the page.
 */
function tableBox(): Partial<Record<'top' | 'left' | 'width' | 'height' | 'right' | 'bottom', string>> {
  const map = window.innerWidth >= 1280 ? document.querySelector('[data-dice-table]')?.getBoundingClientRect() : undefined;
  if (!map) return {};
  const top = Math.max(map.top, 0);
  const left = Math.max(map.left, 0);
  const width = Math.min(map.right, window.innerWidth) - left;
  const height = Math.min(map.bottom, window.innerHeight) - top;
  return width >= NARROWEST && height >= NARROWEST ? { top: `${top}px`, left: `${left}px`, width: `${width}px`, height: `${height}px`, right: 'auto', bottom: 'auto' } : {};
}

/** A natural 20 or a natural 1 on the die that counts. */
function toneOf(roll: StagedRoll): Caption['tone'] {
  const d20 = roll.roll.terms.find((t) => t.type === 'dice' && t.sides === 20);
  if (d20?.type !== 'dice') return null;
  const counted = d20.rolls.filter((_, i) => d20.kept[i] ?? true);
  if (counted.length !== 1) return null;
  return counted[0] === 20 ? 'best' : counted[0] === 1 ? 'worst' : null;
}

const TRY_ID = 'try-out';
const TRY_SIDES = [4, 6, 8, 10, 12, 20, 100];

/** The 3D dice of a campaign: every roll this person may see falls on the screen before its result shows. */
export function DiceProvider({ campaignId, userId, children }: { campaignId: string; userId: string; children: React.ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const [prefs, setPrefs] = useState<DicePrefs>({ on: null, style: DEFAULT_DICE_STYLE });
  const [reduced, setReduced] = useState(true);
  const [mounted, setMounted] = useState(false);
  const [claims, setClaims] = useState(0);
  const [failed, setFailed] = useState(false);
  const [captions, setCaptions] = useState<Caption[]>([]);
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const membersRef = useRef<ChatMember[]>([]);
  const styleRef = useRef(prefs.style);
  styleRef.current = prefs.style;
  /** The style of each person who is here now, from their own device. */
  const stylesRef = useRef(new Map<string, string>());
  const playRef = useRef<((roll: StagedRoll) => void) | null>(null);

  useEffect(() => {
    setPrefs(readDicePrefs(browserStorage()));
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const read = () => setReduced(motion.matches);
    read();
    setMounted(true);
    motion.addEventListener('change', read);
    return () => motion.removeEventListener('change', read);
  }, []);

  const on = mounted && diceAreOn(prefs, reduced);

  const change = useCallback((next: Partial<DicePrefs>) => {
    setPrefs((before) => {
      const after = { ...before, ...next };
      writeDicePrefs(browserStorage(), after);
      return after;
    });
  }, []);

  // Everyone says which dice they use, so that a roll has the same look on every screen.
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const joinedRef = useRef(false);
  useEffect(() => {
    if (!mounted) return;
    const channel = supabase.channel(`dice:${campaignId}`, { config: { presence: { key: userId } } });
    channelRef.current = channel;
    channel
      .on('presence', { event: 'sync' }, () => {
        const next = new Map<string, string>();
        for (const [who, places] of Object.entries(channel.presenceState<{ style?: unknown; at?: unknown }>())) {
          // Someone with two tabs open: the last choice counts.
          const last = [...places].sort((a, b) => Number(b.at ?? 0) - Number(a.at ?? 0))[0];
          next.set(who, diceStyle(last?.style).id);
        }
        stylesRef.current = next;
      })
      .subscribe((status) => {
        joinedRef.current = status === 'SUBSCRIBED';
        if (status === 'SUBSCRIBED') void channel.track({ style: styleRef.current, at: Date.now() });
      });
    return () => {
      joinedRef.current = false;
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [supabase, campaignId, userId, mounted]);
  useEffect(() => {
    if (joinedRef.current) void channelRef.current?.track({ style: prefs.style, at: Date.now() });
  }, [prefs.style]);

  useEffect(() => {
    if (!on) return;
    let stopped = false;
    let scene: DiceScene | null = null;
    let loading: Promise<DiceScene | null> | null = null;
    let waiting: StagedRoll[] = [];
    let running = false;
    let wake: (() => void) | null = null;

    const load = () =>
      (loading ??= import('./diceScene')
        .then(({ DiceScene }) => {
          if (stopped || !canvasRef.current) return null;
          scene = new DiceScene(canvasRef.current, getComputedStyle(document.body).fontFamily);
          return scene;
        })
        .catch(() => {
          // No WebGL, or no network for the code: results show at once, as before the dice existed.
          if (!stopped) setFailed(true);
          return null;
        }));

    const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
    /** Waits, but not longer than `least` once another roll arrives. */
    const stay = async (least: number, most: number) => {
      await pause(least);
      if (waiting.length > 0 || stopped) return;
      await Promise.race([pause(most - least), new Promise<void>((resolve) => (wake = resolve))]);
      wake = null;
    };

    const captionOf = (roll: StagedRoll): Caption => {
      if (roll.id.startsWith(TRY_ID)) return { id: roll.id, who: 'Trying the dice', text: 'only you see this', total: null, secret: false, tone: null };
      const who = membersRef.current.find((m) => m.user_id === roll.userId)?.display_name ?? '';
      return { id: roll.id, who, text: roll.label || roll.roll.expression, total: roll.roll.total, secret: roll.secret, tone: toneOf(roll) };
    };

    const run = async () => {
      running = true;
      try {
        await pause(GATHER_MS);
        while (waiting.length > 0 && !stopped) {
          const batch: { roll: StagedRoll; dice: PlannedDie[] }[] = [];
          let count = 0;
          const rest: StagedRoll[] = [];
          for (const roll of waiting) {
            const dice = planDice(roll.roll);
            if (dice.length === 0) rollStage.reveal(roll.id);
            else if (rest.length === 0 && count + dice.length <= MAX_DICE) {
              batch.push({ roll, dice });
              count += dice.length;
            } else rest.push(roll);
          }
          waiting = rest;
          if (batch.length === 0) continue;
          const reveal = () => batch.forEach(({ roll }) => rollStage.reveal(roll.id));
          const ready = scene ?? (await Promise.race([load(), pause(LOAD_MS).then(() => null)]));
          if (stopped) return;
          if (!ready || !ready.works || document.hidden) {
            reveal();
            continue;
          }
          setCaptions([]);
          if (boxRef.current) {
            boxRef.current.removeAttribute('style');
            Object.assign(boxRef.current.style, tableBox());
          }
          try {
            const list = batch.flatMap(({ roll, dice }) => {
              const mine = roll.userId === userId;
              const style = diceStyle(mine ? styleRef.current : stylesRef.current.get(roll.userId ?? ''));
              return dice.map((die) => ({ ...die, style }));
            });
            await ready.throw(list, batch[0].roll.id);
          } catch {
            setFailed(true);
            reveal();
            continue;
          }
          reveal();
          if (stopped) return;
          setCaptions(batch.map(({ roll }) => captionOf(roll)));
          await stay(STAY_BUSY_MS, STAY_MS);
          if (waiting.length === 0 && !stopped) {
            setCaptions([]);
            await ready.clear();
          }
        }
      } finally {
        running = false;
      }
    };

    const play = (roll: StagedRoll) => {
      if (document.hidden) {
        rollStage.reveal(roll.id);
        return;
      }
      waiting.push(roll);
      wake?.();
      if (!running) void run();
    };
    playRef.current = play;
    const detach = rollStage.attach(play);
    // The code comes after the page is ready, so the first roll does not wait for it.
    const early = setTimeout(() => void load(), 1200);

    return () => {
      stopped = true;
      clearTimeout(early);
      detach();
      playRef.current = null;
      wake?.();
      setCaptions([]);
      scene?.dispose();
    };
  }, [on, userId]);

  const tryOut = useCallback(() => {
    playRef.current?.({
      id: `${TRY_ID}-${Date.now()}`,
      userId,
      label: '',
      secret: false,
      roll: {
        expression: '',
        total: 0,
        terms: TRY_SIDES.map((sides) => {
          const value = 1 + Math.floor(Math.random() * sides);
          return { type: 'dice', sign: 1, count: 1, sides, keep: null, rolls: [value], kept: [true], subtotal: value };
        }),
      },
    });
  }, [userId]);

  const setMembers = useCallback((members: ChatMember[]) => {
    membersRef.current = members;
  }, []);
  const claimControl = useCallback(() => {
    setClaims((n) => n + 1);
    return () => setClaims((n) => n - 1);
  }, []);
  const setOn = useCallback((next: boolean) => change({ on: next }), [change]);
  const setStyle = useCallback((style: string) => change({ style }), [change]);

  const floats = mounted && claims === 0;
  const value = useMemo(
    () => ({ on, style: prefs.style, setOn, setStyle, tryOut, failed, setMembers, claimControl, floats }),
    [on, prefs.style, setOn, setStyle, tryOut, failed, setMembers, claimControl, floats],
  );

  return (
    <Context.Provider value={value}>
      {children}
      {on && (
        // Over everything, the log drawer of a phone included, and never in the way of a click.
        <div ref={boxRef} className="pointer-events-none fixed inset-0 z-50 print:hidden xl:right-80" aria-hidden data-testid="dice-3d" data-rolls={captions.map((c) => c.id).join(' ')}>
          {/* A new canvas each time the dice are turned on: the old one's graphics were released. */}
          <canvas ref={canvasRef} className="h-full w-full opacity-0 transition-opacity duration-300" />
          {captions.length > 0 && (
            <ul className="absolute inset-x-3 bottom-20 xl:bottom-4 mx-auto flex w-fit max-w-md flex-col gap-1">
              {captions.slice(0, CAPTION_ROLLS).map((c) => (
                <li key={c.id} className="flex items-center gap-3 rounded-md border border-line-strong bg-ink px-3 py-1.5 text-aux">
                  {c.total !== null && (
                    <span className={`num min-w-8 text-center text-title ${c.tone === 'best' ? 'text-teal' : c.tone === 'worst' ? 'text-danger-soft' : 'text-bone'}`}>{c.total}</span>
                  )}
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-bone">{c.who}</span>
                    <span className="block truncate text-mist">{c.text}</span>
                    {c.secret && <span className="block text-ember">{GM_ROLL_TAG}</span>}
                  </span>
                </li>
              ))}
              {captions.length > CAPTION_ROLLS && <li className="text-center text-aux text-bone">and {captions.length - CAPTION_ROLLS} more in the table log</li>}
            </ul>
          )}
        </div>
      )}
    </Context.Provider>
  );
}
