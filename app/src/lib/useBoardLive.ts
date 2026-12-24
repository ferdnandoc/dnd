'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { addPing, activePings, parsePing, presenceList, PING_TTL_MS, type Ping, type Presence } from '@/lib/boardLive';
import { channelHasName } from '@/lib/tokenSync';

/**
 * Ephemeral board channel: pings (broadcast) and who is online (presence).
 * Nothing is stored. Positions are in map pixels so every screen agrees.
 */
export function useBoardLive({
  supabase,
  mapId,
  userId,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, any, any>;
  mapId: string;
  userId: string;
}) {
  const [pings, setPings] = useState<Ping[]>([]);
  const [online, setOnline] = useState<Presence[]>([]);
  const [isLive, setIsLive] = useState(false);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const nameRef = useRef('Player');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const subscribedRef = useRef(false);

  // Expiry is shared by received pings and the sender's own ping: the
  // sender never receives its own broadcast back, so without this the
  // sender's ping stayed on its own screen indefinitely.
  const expire = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setPings((p) => activePings(p, Date.now())), PING_TTL_MS + 50);
  }, []);

  useEffect(() => {
    let cancelled = false;
    // Same topic for everyone on the map, otherwise pings and presence never leave this browser.
    const topic = `board-live:${mapId}`;
    for (const existing of supabase.getChannels()) {
      if (channelHasName(existing.topic, topic)) void supabase.removeChannel(existing);
    }
    const channel = supabase.channel(topic, { config: { private: true, presence: { key: userId } } });
    channelRef.current = channel;
    channel
      .on('broadcast', { event: 'ping' }, ({ payload }) => {
        const ping = parsePing(payload);
        if (!ping) return;
        setPings((prev) => addPing(prev, { ...ping, at: Date.now() }, Date.now()));
        expire();
      })
      .on('presence', { event: 'sync' }, () => {
        setOnline(presenceList(channel.presenceState() as unknown as Record<string, Presence[]>));
      })
      .subscribe(async (status) => {
        subscribedRef.current = status === 'SUBSCRIBED';
        setIsLive(status === 'SUBSCRIBED');
        if (status !== 'SUBSCRIBED' || cancelled) return;
        const { data } = await supabase.from('profiles').select('display_name').eq('id', userId).maybeSingle();
        if (cancelled) return;
        nameRef.current = (data as { display_name?: string } | null)?.display_name || 'Player';
        await channel.track({ userId, name: nameRef.current });
      });
    return () => {
      cancelled = true;
      subscribedRef.current = false;
      setIsLive(false);
      if (timerRef.current) clearTimeout(timerRef.current);
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [supabase, mapId, userId, expire]);

  const sendPing = useCallback(
    async (x: number, y: number): Promise<'ok' | 'timed out' | 'error' | 'not-subscribed'> => {
      // Before SUBSCRIBED a send would fall back to HTTP and be lost in
      // silence; presence keeps working in that state, so the sender
      // would never know. Mirror useBoardSync's guard and report it.
      if (!subscribedRef.current || !channelRef.current) return 'not-subscribed';
      const ping: Ping = { id: crypto.randomUUID(), userId, name: nameRef.current, x, y, at: Date.now() };
      setPings((prev) => addPing(prev, ping, Date.now()));
      expire();
      const status = await channelRef.current.send({ type: 'broadcast', event: 'ping', payload: ping });
      return (status === 'ok' || status === 'timed out' ? status : 'error') as 'ok' | 'timed out' | 'error';
    },
    [userId, expire],
  );

  return { pings, online, sendPing, isLive };
}
