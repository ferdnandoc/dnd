'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createClient } from '@/lib/supabase/client';
import { channelHasName } from '@/lib/tokenSync';
import { showsPauseNotice } from '@/lib/safety';
import { PauseNotice } from './PauseNotice';
import { SafetyControl } from './SafetyControl';

type SafetyRow = { safety_lines: string; safety_veils: string; safety_paused_at: string | null };

type Safety = {
  campaignId: string;
  isDm: boolean;
  lines: string;
  veils: string;
  pausedAt: string | null;
  /** Each returns the error, or null when it worked. */
  pause: () => Promise<{ code?: string; message?: string } | null>;
  resume: () => Promise<{ code?: string; message?: string } | null>;
  save: (lines: string, veils: string) => Promise<{ code?: string; message?: string } | null>;
  /** A page that shows the control in its header claims it, and the floating one goes away. */
  claimControl: () => () => void;
};

const Context = createContext<Safety | null>(null);

/** null outside a campaign the person belongs to. */
export const useSafety = () => useContext(Context);

const NOT_ALLOWED = { code: '42501' };

/** Keeps the lines, the veils and the pause of the campaign in step on every screen. */
export function SafetyProvider({ campaignId, isDm, initial, children }: { campaignId: string; isDm: boolean; initial: SafetyRow; children: ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const [row, setRow] = useState(initial);
  const [closedAt, setClosedAt] = useState<string | null>(null);
  const [claims, setClaims] = useState(0);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Every signal only means "read it again". The newest answer wins when two readings cross.
  const reading = useRef(0);
  const refresh = useCallback(async () => {
    const mine = ++reading.current;
    const { data } = await supabase.from('campaigns').select('safety_lines, safety_veils, safety_paused_at').eq('id', campaignId).maybeSingle();
    if (data && mine === reading.current) setRow(data);
  }, [supabase, campaignId]);

  useEffect(() => {
    const topic = `campaign-safety-${campaignId}`;
    for (const existing of supabase.getChannels()) {
      if (channelHasName(existing.topic, topic)) void supabase.removeChannel(existing);
    }
    const channel = supabase
      .channel(topic)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'campaigns', filter: `id=eq.${campaignId}` }, () => void refresh())
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') void refresh(); // catch up with what changed before, or during a reconnect
      });
    // A phone that slept may have missed the pause.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      void supabase.removeChannel(channel);
    };
  }, [supabase, campaignId, refresh]);

  const pausedAt = row.safety_paused_at;

  const pause = useCallback(async () => {
    const { error } = await supabase.rpc('pause_game', { p_campaign_id: campaignId });
    if (!error) await refresh();
    return error;
  }, [supabase, campaignId, refresh]);

  const resume = useCallback(async () => {
    if (!pausedAt) return null;
    // Only the pause on this screen: if someone asked again meanwhile, no row matches and the new one shows up.
    const { error } = await supabase.from('campaigns').update({ safety_paused_at: null }).eq('id', campaignId).eq('safety_paused_at', pausedAt);
    if (!error) await refresh();
    return error;
  }, [supabase, campaignId, pausedAt, refresh]);

  const save = useCallback(
    async (safety_lines: string, safety_veils: string) => {
      // select() tells an update that changed the row from one that RLS silently ignored.
      const { data, error } = await supabase.from('campaigns').update({ safety_lines, safety_veils }).eq('id', campaignId).select('id');
      if (error) return error;
      if (!data || data.length === 0) return NOT_ALLOWED;
      await refresh();
      return null;
    },
    [supabase, campaignId, refresh],
  );

  const claimControl = useCallback(() => {
    setClaims((n) => n + 1);
    return () => setClaims((n) => n - 1);
  }, []);

  const value = useMemo(
    () => ({ campaignId, isDm, lines: row.safety_lines, veils: row.safety_veils, pausedAt, pause, resume, save, claimControl }),
    [campaignId, isDm, row, pausedAt, pause, resume, save, claimControl],
  );

  return (
    <Context.Provider value={value}>
      {children}
      {mounted && claims === 0 && (
        <div className="fixed bottom-3 left-3 z-30 print:hidden">
          <SafetyControl opens="up" />
        </div>
      )}
      {mounted && showsPauseNotice(pausedAt, closedAt) && <PauseNotice onClose={() => setClosedAt(pausedAt)} />}
    </Context.Provider>
  );
}
