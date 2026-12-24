'use client';

import { useEffect, useRef } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/database.types';
import { AttackSoundQueue, SOUND_CARD_COLUMNS, type SoundCard } from '@/lib/attackSounds';
import { cardRollIds, rollStage } from '@/lib/dice3d/rollStage';
import { CARDS_LIMIT, type AttackCardRow } from '@/lib/useCombatAttacks';

/** An area spell makes one card per target at the same moment: the table hears it once. */
const SAME_MOMENT_MS = 300;

/** Plays the sound of each attack that hits and each spell that works, over the music. `volume` 0 is silence. */
export function AttackSounds({ supabase, campaignId, volume }: { supabase: SupabaseClient<Database>; campaignId: string; volume: number }) {
  const volumeRef = useRef(volume);
  volumeRef.current = volume;

  useEffect(() => {
    let context: AudioContext | null = null;
    const files = new Map<string, Promise<AudioBuffer>>();
    const lastPlayed = new Map<string, number>();
    const queue = new AttackSoundQueue();

    // The browser only allows sound after a click or a key; iOS also takes it back when the app goes away.
    const unlock = () => {
      context ??= new AudioContext();
      if (context.state !== 'running') void context.resume().catch(() => {});
    };
    document.addEventListener('pointerup', unlock);
    document.addEventListener('keydown', unlock);

    const play = async (url: string) => {
      const ctx = context;
      // A sound that cannot be heard now is dropped: later it would mean nothing.
      if (!ctx || ctx.state !== 'running' || volumeRef.current <= 0) return;
      const sound = url.replace(/-\d+\.mp3$/, '');
      if (Date.now() - (lastPlayed.get(sound) ?? 0) < SAME_MOMENT_MS) return;
      lastPlayed.set(sound, Date.now());
      let file = files.get(url);
      if (!file) {
        file = fetch(url)
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${url}: ${r.status}`))))
          .then((data) => ctx.decodeAudioData(data));
        files.set(url, file);
      }
      try {
        const source = ctx.createBufferSource();
        source.buffer = await file;
        const gain = ctx.createGain();
        gain.gain.value = volumeRef.current;
        source.connect(gain).connect(ctx.destination);
        source.start();
      } catch {
        files.delete(url);
      }
    };

    const channel = supabase
      .channel(`attack-sounds-${campaignId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'combat_attacks', filter: `campaign_id=eq.${campaignId}` }, (change) => {
        if (change.eventType === 'DELETE') return;
        const card = change.new as AttackCardRow;
        const url = queue.next(change.eventType, card);
        if (!url) return;
        // The sword is heard when the 3D dice say that it hit, not before.
        if (change.eventType === 'INSERT') rollStage.expect(cardRollIds(card));
        void rollStage.whenShown(cardRollIds(card)).then(() => play(url));
      })
      .subscribe(async (status) => {
        if (status !== 'SUBSCRIBED') return;
        const { data } = await supabase
          .from('combat_attacks')
          .select(SOUND_CARD_COLUMNS)
          .eq('campaign_id', campaignId)
          .order('created_at', { ascending: false })
          .limit(CARDS_LIMIT);
        if (data) queue.load(data as unknown as SoundCard[]);
      });

    return () => {
      document.removeEventListener('pointerup', unlock);
      document.removeEventListener('keydown', unlock);
      void supabase.removeChannel(channel);
      void context?.close();
    };
  }, [supabase, campaignId]);

  return null;
}
