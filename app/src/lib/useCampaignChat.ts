'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Json } from '@/lib/database.types';
import { mergeMessages, type ChatCommand } from '@/lib/chat';
import { createClient } from '@/lib/supabase/client';
import type { ChatMessage } from '@/lib/types';

export const CHAT_PAGE_SIZE = 50;

export type ChatStatus = 'connecting' | 'live' | 'reconnecting';

const ERR_SEND = 'Could not send. Try again.';
const ERR_CLEAR = 'Could not clear the log.';

export function useCampaignChat(campaignId: string, userId: string) {
  const supabase = useMemo(() => createClient(), []);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [status, setStatus] = useState<ChatStatus>('connecting');
  const [hasMore, setHasMore] = useState(false);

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
    setStatus('connecting');

    async function fetchLatest() {
      const { data, error } = await supabase
        .from('chat_messages')
        .select('*')
        .eq('campaign_id', campaignId)
        .order('created_at', { ascending: false })
        .limit(CHAT_PAGE_SIZE);
      if (cancelled || error || !data) return;
      const rows = data as unknown as ChatMessage[];
      // Functional merge keeps any realtime inserts that arrived meanwhile.
      setMessages((prev) => mergeMessages(prev, rows));
      // Only the first load decides hasMore; refetches after a reconnect must
      // not undo pages the user already loaded.
      if (!initialLoaded) {
        initialLoaded = true;
        setHasMore(rows.length === CHAT_PAGE_SIZE);
      }
    }

    // Shows history even if the socket is slow; SUBSCRIBED refetches to close the gap.
    void fetchLatest();

    const channel = supabase
      .channel(`campaign:${campaignId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `campaign_id=eq.${campaignId}` },
        (payload) => {
          const inserted = payload.new as unknown as ChatMessage;
          setMessages((prev) => mergeMessages(prev, [inserted]));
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
          wasLive = true;
          setStatus('live');
          void fetchLatest();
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
      if (error || !data) return;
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

  return { messages, status, hasMore, loadOlder, send, clear };
}
