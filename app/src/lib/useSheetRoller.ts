'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Json } from '@/lib/database.types';
import type { RollPayload, Term } from '@/lib/dice';
import { rollStage } from '@/lib/dice3d/rollStage';
import { createClient } from '@/lib/supabase/client';
import type { ChatMessage } from '@/lib/types';
import { attackDamageTerms, d20Terms, modeFromClick, rollLabel, type RollMode } from '@/lib/sheetRolls';

export type RollOutcome = { key: string; roll: RollPayload } | { key: string; error: string };

const ERR_ROLL = 'Could not roll. Try again.';
const LAST_MS = 4000;

export function useSheetRoller(
  campaignId: string,
  characterName: string,
  opts?: { initialSecret?: boolean },
) {
  const supabase = useMemo(() => createClient(), []);
  const [mode, setMode] = useState<RollMode>('normal');
  const [secret, setSecret] = useState(opts?.initialSecret ?? false);
  const [pending, setPending] = useState(false);
  const [last, setLast] = useState<RollOutcome | null>(null);

  const pendingRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const show = useCallback((outcome: RollOutcome) => {
    if (!mountedRef.current) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    setLast(outcome);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setLast(null);
    }, LAST_MS);
  }, []);

  // Runs one roll; returns whether it succeeded.
  const run = useCallback(
    async (key: string, what: string, terms: Term[] | null, forceGm = false): Promise<boolean> => {
      if (pendingRef.current) return false;
      pendingRef.current = true;
      setPending(true);
      try {
        if (!terms) {
          show({ key, error: ERR_ROLL });
          return false;
        }
        const { data, error } = await supabase.rpc('roll_dice', {
          p_campaign_id: campaignId,
          p_terms: terms as unknown as Json,
          p_label: rollLabel(characterName, what),
          p_visibility: secret || forceGm ? 'gm' : 'public',
        });
        const message = data as unknown as ChatMessage | null;
        const roll = message?.roll;
        if (error || !message || !roll) {
          show({ key, error: ERR_ROLL });
          return false;
        }
        // The number shows next to the button when the 3D dice stop.
        rollStage.announce(message);
        void rollStage.whenShown([message.id]).then(() => show({ key, roll }));
        return true;
      } catch {
        show({ key, error: ERR_ROLL });
        return false;
      } finally {
        pendingRef.current = false;
        if (mountedRef.current) setPending(false);
      }
    },
    [campaignId, characterName, secret, show, supabase],
  );

  const rollD20 = useCallback(
    async (key: string, what: string, modifier: number, event?: { shiftKey: boolean; altKey: boolean }) => {
      if (pendingRef.current) return;
      const effective = event ? modeFromClick(event, mode) : mode;
      const ok = await run(key, what, d20Terms(modifier, effective));
      if (ok && mountedRef.current) setMode('normal');
    },
    [mode, run],
  );

  const rollDamage = useCallback(
    async (key: string, what: string, damageDice: string, bonus: number) => {
      await run(key, what, attackDamageTerms(damageDice, bonus));
    },
    [run],
  );

  // Rolls already-parsed terms (used by saved macros); returns whether it succeeded.
  const rollTerms = useCallback(
    (key: string, what: string, terms: Term[], gm = false) => run(key, what, terms, gm),
    [run],
  );

  return { mode, setMode, secret, setSecret, pending, last, rollD20, rollDamage, rollTerms };
}
