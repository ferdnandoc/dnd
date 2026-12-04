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
  const channelRef = useRef<RealtimeChannel | null>(null);
  const nameRef = useRef('Player');

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    // Same topic for everyone on the map, otherwise pings and presence never leave this browser.
    const topic = `board-live:${mapId}`;
    for (const existing of supabase.getChannels()) {
      if (channelHasName(existing.topic, topic)) void supabase.removeChannel(existing);
    }
    const channel = supabase.channel(topic, { config: { presence: { key: userId } } });
    channelRef.current = channel;
    const expire = () => {
      timer = setTimeout(() => setPings((p) => activePings(p, Date.now())), PING_TTL_MS + 50);
    };
    channel
      .on('broadcast', { event: 'ping' }, ({ payload }) => {
        const ping = parsePing(payload);
        if (!ping) return;
        setPings((prev) => addPing(prev, { ...ping, at: Date.now() }, Date.now()));
        if (timer) clearTimeout(timer);
        expire();
      })
      .on('presence', { event: 'sync' }, () => {
        setOnline(presenceList(channel.presenceState() as unknown as Record<string, Presence[]>));
      })
      .subscribe(async (status) => {
        if (status !== 'SUBSCRIBED' || cancelled) return;
        const { data } = await supabase.from('profiles').select('display_name').eq('id', userId).maybeSingle();
        if (cancelled) return;
        nameRef.current = (data as { display_name?: string } | null)?.display_name || 'Player';
        await channel.track({ userId, name: nameRef.current });
      });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [supabase, mapId, userId]);

  const sendPing = useCallback(
    (x: number, y: number) => {
      const ping: Ping = { id: crypto.randomUUID(), userId, name: nameRef.current, x, y, at: Date.now() };
      setPings((prev) => addPing(prev, ping, Date.now()));
      void channelRef.current?.send({ type: 'broadcast', event: 'ping', payload: ping });
    },
    [userId],
  );

  return { pings, online, sendPing };
}
