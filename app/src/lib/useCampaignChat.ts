'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Json } from '@/lib/database.types';
import { mergeMessages, type ChatCommand } from '@/lib/chat';
import { rollStage } from '@/lib/dice3d/rollStage';
import { createClient } from '@/lib/supabase/client';
import type { ChatMessage } from '@/lib/types';

export const CHAT_PAGE_SIZE = 50;

export type ChatStatus = 'connecting' | 'live' | 'reconnecting';

const ERR_SEND = 'Could not send. Try again.';
const ERR_CLEAR = 'Could not clear the log.';
const ERR_LOAD = 'Could not load the log.';

export function useCampaignChat(campaignId: string, userId: string) {
  const supabase = useMemo(() => createClient(), []);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [status, setStatus] = useState<ChatStatus>('connecting');
  const [hasMore, setHasMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Mirrors for callbacks that must read the latest value without re-creating.
  const messagesRef = useRef<ChatMessage[]>([]);
  const loadingOlderRef = useRef(false);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Initial load, realtime subscription and reconnect refetch. Everything is
  // scoped to this effect run, so Strict Mode's double invocation just tears
  // down the first channel and starts a clean one.
  useEffect(() => {
    let cancelled = false;
    let wasLive = false;
    let initialLoaded = false;

    setMessages([]);
    setHasMore(false);
    setLoadError(null);
    setStatus('connecting');

    async function fetchLatest(replace = false) {
      const startedAt = new Date().toISOString();
      const { data, error } = await supabase
        .from('chat_messages')
        .select('*')
        .eq('campaign_id', campaignId)
        .order('created_at', { ascending: false })
        .limit(CHAT_PAGE_SIZE);
      if (cancelled) return;
      if (error || !data) {
        setLoadError(ERR_LOAD);
        return;
      }
      setLoadError(null);
      const rows = data as unknown as ChatMessage[];
      if (replace) {
        // Reconnect: replace, so a log cleared while offline disappears and no gap remains.
        // Keep messages realtime delivered while the request was in flight: anything
        // newer than the newest fetched row, or newer than the request start if the page is empty.
        const cutoff = rows.length > 0 ? rows.reduce((max, r) => (r.created_at > max ? r.created_at : max), '') : startedAt;
        setMessages((prev) => mergeMessages(rows, prev.filter((m) => m.created_at > cutoff)));
        setHasMore(rows.length === CHAT_PAGE_SIZE);
      } else {
        // First load: functional merge keeps realtime inserts that arrived meanwhile.
        setMessages((prev) => mergeMessages(prev, rows));
        if (!initialLoaded) setHasMore(rows.length === CHAT_PAGE_SIZE);
      }
      initialLoaded = true;
    }

    // Shows history even if the socket is slow; SUBSCRIBED refetches to close the gap.
    void fetchLatest();

    // The browser client is a singleton and channel(topic) returns an existing
    // channel with the same topic. After a page navigation the old panel's
    // channel can still be 'leaving', and reusing it would make subscribe() a
    // no-op. A unique topic per effect run avoids that.
    const channel = supabase
      .channel(`campaign:${campaignId}:${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `campaign_id=eq.${campaignId}` },
        (payload) => {
          const inserted = payload.new as unknown as ChatMessage;
          rollStage.announce(inserted);
          setMessages((prev) => mergeMessages(prev, [inserted]));
        },
      )
      // A roll the GM made public (combat_attack_publish) arrives as an UPDATE: upsert by id.
      // For a player it is new; for the GM it replaces the row and the "GM roll" tag goes away.
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'chat_messages', filter: `campaign_id=eq.${campaignId}` },
        (payload) => {
          const updated = payload.new as unknown as ChatMessage;
          // The dice fall for who sees the roll for the first time, not again for the GM.
          if (!messagesRef.current.some((m) => m.id === updated.id)) rollStage.announce(updated);
          setMessages((prev) => mergeMessages(prev, [updated]));
        },
      )
      // DELETE events carry only the primary key, so they cannot be filtered by campaign.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'chat_messages' }, (payload) => {
        const removedId = (payload.old as { id?: string } | null)?.id;
        if (!removedId) return;
        setMessages((prev) => (prev.some((m) => m.id === removedId) ? prev.filter((m) => m.id !== removedId) : prev));
      })
      .subscribe((subscribeStatus) => {
        if (cancelled) return;
        if (subscribeStatus === 'SUBSCRIBED') {
          const isReconnect = wasLive;
          wasLive = true;
          setStatus('live');
          void fetchLatest(isReconnect);
        } else if (wasLive) {
          setStatus('reconnecting');
        }
      });

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  }, [campaignId, supabase]);

  const loadOlder = useCallback(async () => {
    if (loadingOlderRef.current) return;
    const oldest = messagesRef.current[0];
    if (!oldest) return;
    loadingOlderRef.current = true;
    try {
      const { data, error } = await supabase
        .from('chat_messages')
        .select('*')
        .eq('campaign_id', campaignId)
        .lt('created_at', oldest.created_at)
        .order('created_at', { ascending: false })
        .limit(CHAT_PAGE_SIZE);
      if (error || !data) {
        setLoadError(ERR_LOAD);
        return;
      }
      setLoadError(null);
      const rows = data as unknown as ChatMessage[];
      setMessages((prev) => mergeMessages(prev, rows));
      setHasMore(rows.length === CHAT_PAGE_SIZE);
    } finally {
      loadingOlderRef.current = false;
    }
  }, [campaignId, supabase]);

  const send = useCallback(
    async (command: Exclude<ChatCommand, { kind: 'error' }>): Promise<{ error: string | null }> => {
      let row: ChatMessage | null = null;
      if (command.kind === 'roll') {
        const { data, error } = await supabase.rpc('roll_dice', {
          p_campaign_id: campaignId,
          p_terms: command.terms as unknown as Json,
          p_label: command.label,
          p_visibility: command.visibility,
        });
        if (error || !data) return { error: ERR_SEND };
        row = data as unknown as ChatMessage;
      } else {
        // Only these columns are insertable by clients; id, created_at and roll are server-owned.
        const base = { campaign_id: campaignId, author_user_id: userId, kind: 'message', body: command.body };
        const { data, error } = await supabase
          .from('chat_messages')
          .insert(
            command.kind === 'message'
              ? { ...base, visibility: 'public' }
              : { ...base, visibility: 'whisper', recipient_user_id: command.recipientUserId },
          )
          .select()
          .single();
        if (error || !data) return { error: ERR_SEND };
        row = data as unknown as ChatMessage;
      }
      const inserted = row;
      rollStage.announce(inserted);
      setMessages((prev) => mergeMessages(prev, [inserted]));
      return { error: null };
    },
    [campaignId, userId, supabase],
  );

  const clear = useCallback(async (): Promise<{ error: string | null }> => {
    const { error } = await supabase.rpc('clear_chat_log', { p_campaign_id: campaignId });
    if (error) return { error: ERR_CLEAR };
    setMessages([]);
    setHasMore(false);
    return { error: null };
  }, [campaignId, supabase]);

  return { messages, status, hasMore, loadError, loadOlder, send, clear };
}
