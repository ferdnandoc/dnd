'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { browserStorage } from '@/lib/collapsedSections';
import {
  builtinTrackUrl,
  DEFAULT_OWN_SOUND,
  expectedPosition,
  outputVolume,
  parseSoundtrackAuto,
  parseSoundtrackNow,
  readOwnSound,
  shouldSeek,
  writeOwnSound,
  type OwnSound,
  type SoundtrackAction,
  type SoundtrackNow,
} from '@/lib/soundtrack';
import { createClient } from '@/lib/supabase/client';
import { AttackSounds } from './AttackSounds';

// Long enough for a session: the browser asks for more of the file with the same address.
const SIGNED_SECONDS = 12 * 60 * 60;
/** The music goes out and comes in instead of being cut. */
const FADE_MS = 1000;

type SoundtrackContext = {
  campaignId: string;
  isDm: boolean;
  /** The site admin also manages the tracks shared by every campaign. */
  isAdmin: boolean;
  now: SoundtrackNow | null;
  /** The music follows the active map and the combat. */
  auto: boolean;
  /** The browser only plays sound after a click or a key on the page. */
  blocked: boolean;
  /** This device could not load or decode the track. */
  failed: boolean;
  own: OwnSound;
  setOwn: (own: OwnSound) => void;
  /** Game master: resolves to an error to show, or null. */
  control: (action: SoundtrackAction, trackId?: string) => Promise<{ message: string } | null>;
  setTableVolume: (volume: number) => Promise<{ message: string } | null>;
  /** A page that shows the control in its own header calls this, and the floating one goes away. */
  claimControl: () => () => void;
  /** Whether the floating control of the layout shows on this page. */
  floats: boolean;
};

const Context = createContext<SoundtrackContext | null>(null);

export function useSoundtrack(): SoundtrackContext | null {
  return useContext(Context);
}

/**
 * Plays the soundtrack of the campaign. It lives in the layout of the campaign, so the music goes on while
 * people move between maps, sheets and the journal. The database says what is on and where the music is; this
 * follows it, and jumps only when the difference can be heard.
 */
export function SoundtrackProvider({ campaignId, isDm, isAdmin, children }: { campaignId: string; isDm: boolean; isAdmin: boolean; children: ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [now, setNow] = useState<SoundtrackNow | null>(null);
  const [auto, setAuto] = useState(true);
  const [blocked, setBlocked] = useState(false);
  const [failed, setFailed] = useState(false);
  const [own, setOwnState] = useState(DEFAULT_OWN_SOUND);
  const [claims, setClaims] = useState(0);
  // The server cannot know that a page claims the control, so the floating one waits for the browser.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const nowRef = useRef(now);
  nowRef.current = now;
  const loadedPath = useRef<string | null>(null);
  // What the player holds: during a fade it is still the track before.
  const playerPath = useRef<string | null>(null);
  const retried = useRef(false);
  const requestRef = useRef(0);
  const levelRef = useRef(1);
  const fadeRef = useRef(1);
  const fadeTimer = useRef<number>();

  /** Moves the fade to 0 or 1 and resolves when it gets there, or never if another fade takes over. */
  const fadeTo = useCallback((target: 0 | 1) => {
    window.clearInterval(fadeTimer.current);
    return new Promise<void>((resolve) => {
      const start = Date.now();
      const from = fadeRef.current;
      const step = () => {
        // By the clock: a tab in the background runs its timers once a second.
        const t = Math.min(1, (Date.now() - start) / FADE_MS);
        fadeRef.current = from + (target - from) * t;
        if (audioRef.current) audioRef.current.volume = levelRef.current * fadeRef.current;
        if (t < 1) return;
        window.clearInterval(fadeTimer.current);
        resolve();
      };
      fadeTimer.current = window.setInterval(step, 50);
      step();
    });
  }, []);
  useEffect(() => () => window.clearInterval(fadeTimer.current), []);

  useEffect(() => setOwnState(readOwnSound(browserStorage())), []);

  const refresh = useCallback(async () => {
    const request = ++requestRef.current;
    const sent = Date.now();
    const { data, error } = await supabase.rpc('soundtrack_now', { p_campaign_id: campaignId });
    // An older answer that arrives late must not undo a newer one.
    if (error || request !== requestRef.current) return;
    setAuto(parseSoundtrackAuto(data));
    setNow(parseSoundtrackNow(data, (sent + Date.now()) / 2));
  }, [supabase, campaignId]);

  useEffect(() => {
    void refresh();
    const channel = supabase
      .channel(`soundtrack-${campaignId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'soundtrack_state', filter: `campaign_id=eq.${campaignId}` }, () => void refresh())
      // The database starts sending changes a moment after the channel opens, and says so here.
      .on('system', {}, () => void refresh())
      .subscribe((status: string) => {
        // Also covers what changed between the first read and the subscription.
        if (status === 'SUBSCRIBED') void refresh();
      });
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      void supabase.removeChannel(channel);
    };
  }, [supabase, campaignId, refresh]);

  /** Makes the player match the state. Safe to call at any time. */
  const follow = useCallback(() => {
    const audio = audioRef.current;
    const state = nowRef.current;
    if (!audio || !state || playerPath.current !== state.audioPath) return;
    audio.loop = state.loop;
    if (audio.readyState >= HTMLMediaElement.HAVE_METADATA) {
      const expected = expectedPosition(state, Date.now(), audio.duration);
      if (shouldSeek(audio.currentTime, expected, audio.duration, state.loop)) audio.currentTime = expected;
    }
    if (!state.playing) {
      audio.pause();
      setBlocked(false);
    } else if (audio.paused) {
      audio.play().then(
        () => setBlocked(false),
        (e: unknown) => {
          if (e instanceof DOMException && e.name === 'NotAllowedError') setBlocked(true);
        },
      );
    }
  }, []);

  const load = useCallback(
    async (path: string) => {
      const audio = audioRef.current;
      if (!audio) return;
      loadedPath.current = path;
      const builtin = builtinTrackUrl(path);
      const [url] = await Promise.all([
        builtin ?? supabase.storage.from('soundtrack').createSignedUrl(path, SIGNED_SECONDS).then(({ data }) => data?.signedUrl),
        audio.paused ? null : fadeTo(0),
      ]);
      if (loadedPath.current !== path) return;
      if (!url) {
        loadedPath.current = null;
        audio.pause();
        setFailed(true);
        return;
      }
      audio.src = url;
      playerPath.current = path;
      void fadeTo(1);
      follow();
    },
    [supabase, follow, fadeTo],
  );

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!now) {
      loadedPath.current = null;
      setBlocked(false);
      setFailed(false);
      void (audio.paused ? Promise.resolve() : fadeTo(0)).then(() => {
        if (loadedPath.current !== null) return;
        audio.pause();
        audio.removeAttribute('src');
        playerPath.current = null;
      });
    } else if (loadedPath.current !== now.audioPath) {
      retried.current = false;
      setFailed(false);
      void load(now.audioPath);
    } else follow();
  }, [now, load, follow, fadeTo]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    // While the last track fades out there is no state any more: keep the volume it had.
    if (now) levelRef.current = outputVolume(now.volume, own);
    audio.volume = levelRef.current * fadeRef.current;
    audio.muted = own.muted;
  }, [now, own]);

  // A slow connection or a sleeping device falls behind little by little.
  useEffect(() => {
    if (!now?.playing) return;
    const id = window.setInterval(follow, 30_000);
    return () => window.clearInterval(id);
  }, [now?.playing, follow]);

  // The next click or key anywhere on the page is enough for the browser to allow the sound.
  useEffect(() => {
    if (!blocked) return;
    document.addEventListener('pointerup', follow);
    document.addEventListener('keydown', follow);
    return () => {
      document.removeEventListener('pointerup', follow);
      document.removeEventListener('keydown', follow);
    };
  }, [blocked, follow]);

  const onError = () => {
    const path = loadedPath.current;
    if (!path || !audioRef.current?.getAttribute('src')) return;
    // Once with a fresh address, in case the old one expired; after that the problem is the file or the device.
    if (retried.current) setFailed(true);
    else {
      retried.current = true;
      void load(path);
    }
  };

  const setOwn = useCallback((next: OwnSound) => {
    setOwnState(next);
    writeOwnSound(browserStorage(), next);
  }, []);

  const control = useCallback(
    async (action: SoundtrackAction, trackId?: string) => {
      const { error } = await supabase.rpc('soundtrack_control', { p_campaign_id: campaignId, p_action: action, p_track_id: trackId });
      if (!error) await refresh();
      return error;
    },
    [supabase, campaignId, refresh],
  );

  const setTableVolume = useCallback(
    async (volume: number) => {
      const { error } = await supabase.from('soundtrack_state').update({ volume }).eq('campaign_id', campaignId);
      if (!error) await refresh();
      return error;
    },
    [supabase, campaignId, refresh],
  );

  const claimControl = useCallback(() => {
    setClaims((n) => n + 1);
    return () => setClaims((n) => n - 1);
  }, []);

  const floats = mounted && claims === 0;
  const value = useMemo(
    () => ({ campaignId, isDm, isAdmin, now, auto, blocked, failed, own, setOwn, control, setTableVolume, claimControl, floats }),
    [campaignId, isDm, isAdmin, now, auto, blocked, failed, own, setOwn, control, setTableVolume, claimControl, floats],
  );

  return (
    <Context.Provider value={value}>
      {children}
      <audio ref={audioRef} preload="auto" onLoadedMetadata={follow} onError={onError} onEnded={() => void refresh()} data-testid="soundtrack-audio" />
      <AttackSounds supabase={supabase} campaignId={campaignId} volume={own.muted ? 0 : own.effects} />
    </Context.Provider>
  );
}
