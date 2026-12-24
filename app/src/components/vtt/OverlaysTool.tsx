'use client';

import { useCallback, useEffect, useId, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { HelpToggle } from '@/components/ui/HelpToggle';
import { SectionToggle } from '@/components/ui/SectionToggle';
import { useCollapsed } from '@/components/ui/useCollapsed';
import { compactInputClasses, compactSelectClasses, fileInputClasses } from '@/components/ui/styles';
import { safeFileName, validateMapImage } from '@/lib/formMessages';
import {
  applyOverlayEvent,
  clampOverlayPatch,
  expiryFromMinutes,
  nextExpiry,
  OVERLAY_COLORS,
  OVERLAY_SAVE_ERROR,
  overlayBox,
  overlayImagePath,
  overlaysOf,
  type OverlayLayer,
  type OverlayRow,
  type OverlayShape,
} from '@/lib/mapOverlays';

export type OverlayGeometry = { cellSize: number; offsetX: number; offsetY: number; width: number; height: number };
type Placement = { onCell: (col: number, row: number) => void; onCancel: () => void; message?: string } | null;

// Tokens use z 9 to 20 and the selection box 25: effects sit under the tokens, the foreground over them.
const EFFECT_Z = 5;
const FOREGROUND_Z = 22;

function readImageSize(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('unreadable image'));
    };
    img.src = url;
  });
}

function OverlayDrawing({ o, g, imageUrl, z, dmHidden }: { o: OverlayRow; g: OverlayGeometry; imageUrl: string | null; z: number; dmHidden: boolean }) {
  const box = overlayBox(o, g);
  return (
    <div
      aria-hidden
      data-testid={`overlay-${o.layer}`}
      className="pointer-events-none absolute"
      style={{
        ...box,
        zIndex: z,
        opacity: dmHidden ? Math.min(o.opacity, 0.5) : o.opacity,
        transform: o.rotation ? `rotate(${o.rotation}deg)` : undefined,
        transformOrigin: 'center',
        outline: dmHidden ? '2px dashed #E8873A' : undefined,
        borderRadius: o.shape === 'ellipse' ? '50%' : undefined,
        background: o.shape === 'image' ? undefined : o.color,
      }}
    >
      {o.shape === 'image' && imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt="" draggable={false} className="h-full w-full" />
      )}
    </div>
  );
}

/**
 * Overlays of a map: the foreground (an image or a shape painted above the tokens) and effect markers
 * (an area painted under the tokens, optionally gone after some minutes). Everyone reads the ones that are
 * shown (RLS), only the game master writes. Returns the side panel (game master only) and two draw functions
 * the board calls with its pixel geometry. A change is announced on a broadcast so a screen that just lost
 * the right to read an overlay (it was hidden) drops it without a reload.
 */
export function useOverlaysTool({
  supabase,
  mapId,
  campaignId,
  isDm,
  showHidden,
  cols,
  rows,
  setPlacement,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, any, any>;
  mapId: string;
  campaignId: string;
  isDm: boolean;
  /** The game master's own view also draws the overlays that are not shown yet. */
  showHidden: boolean;
  cols: number;
  rows: number;
  setPlacement: Dispatch<SetStateAction<Placement>>;
}) {
  const headingId = useId();
  const [list, setList] = useState<OverlayRow[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const { open, toggle: toggleOpen } = useCollapsed('overlays', false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [layer, setLayer] = useState<OverlayLayer>('effect');
  const [shape, setShape] = useState<OverlayShape>('ellipse');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const channelRef = useRef<{ send: (m: { type: 'broadcast'; event: string; payload: object }) => unknown } | null>(null);

  const reload = useCallback(() => {
    void supabase
      .from('map_overlays')
      .select('*')
      .eq('map_id', mapId)
      .order('created_at')
      .then(({ data, error: err }: { data: unknown[] | null; error: unknown }) => {
        if (!err && data) setList(data as unknown as OverlayRow[]);
      });
  }, [supabase, mapId]);

  useEffect(() => {
    reload();
    const handle = (payload: Record<string, unknown>) =>
      setList((prev) =>
        applyOverlayEvent(prev, {
          eventType: payload.eventType as 'INSERT' | 'UPDATE' | 'DELETE',
          new: (payload.new as Record<string, unknown>) ?? {},
          old: (payload.old as Record<string, unknown>) ?? {},
        }),
      );
    let subscribed = 0;
    const channel = supabase
      .channel(`map-overlays-${mapId}`, { config: { private: true } })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'map_overlays', filter: `map_id=eq.${mapId}` }, handle)
      // DELETE events carry only the primary key, so they cannot be filtered by map.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'map_overlays' }, handle)
      .on('broadcast', { event: 'overlays-changed' }, () => reload())
      .subscribe((status: string) => {
        if (status === 'SUBSCRIBED') {
          subscribed += 1;
          if (subscribed > 1) reload();
        }
      });
    channelRef.current = channel;
    return () => {
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [supabase, mapId, reload]);

  // Wake up exactly when the next effect has to disappear.
  useEffect(() => {
    const next = nextExpiry(list, now);
    if (next === null) return;
    const id = window.setTimeout(() => setNow(Date.now()), Math.max(0, next - Date.now()) + 50);
    return () => window.clearTimeout(id);
  }, [list, now]);

  const notify = () => void channelRef.current?.send({ type: 'broadcast', event: 'overlays-changed', payload: {} });

  const imageUrl = (o: OverlayRow) => (o.image_path ? supabase.storage.from('maps').getPublicUrl(o.image_path).data.publicUrl : null);

  async function add() {
    setError(null);
    setBusy(true);
    let image_path: string | null = null;
    let w = 3;
    let h = 3;
    if (shape === 'image') {
      if (!file) {
        setBusy(false);
        setError('Choose a PNG or JPG image first.');
        return;
      }
      const problem = validateMapImage(file);
      if (problem) {
        setBusy(false);
        setError(problem);
        return;
      }
      try {
        const size = await readImageSize(file);
        w = Math.max(1, cols);
        h = Math.max(0.5, Math.round(((w * size.height) / Math.max(size.width, 1)) * 100) / 100);
      } catch {
        setBusy(false);
        setError('That image could not be read. Choose another file.');
        return;
      }
      image_path = overlayImagePath(campaignId, crypto.randomUUID(), safeFileName(file.name));
      const up = await supabase.storage.from('maps').upload(image_path, file, { contentType: file.type });
      if (up.error) {
        setBusy(false);
        setError(OVERLAY_SAVE_ERROR);
        return;
      }
    }
    const { data, error: err } = await supabase
      .from('map_overlays')
      .insert({
        map_id: mapId,
        layer,
        shape,
        image_path,
        w,
        h,
        x: shape === 'image' ? 0 : Math.max(0, Math.floor((cols - w) / 2)),
        y: shape === 'image' ? 0 : Math.max(0, Math.floor((rows - h) / 2)),
        opacity: shape === 'image' ? 1 : 0.5,
        color: layer === 'effect' ? '#E8873A' : '#0f172a',
      })
      .select('*')
      .single();
    setBusy(false);
    if (err || !data) {
      if (image_path) void supabase.storage.from('maps').remove([image_path]);
      setError(OVERLAY_SAVE_ERROR);
      return;
    }
    const row = data as unknown as OverlayRow;
    setList((prev) => (prev.some((o) => o.id === row.id) ? prev : [...prev, row]));
    setOpenId(row.id);
    setFile(null);
    notify();
  }

  async function update(id: string, patch: Partial<OverlayRow>) {
    setError(null);
    const { data, error: err } = await supabase.from('map_overlays').update(patch).eq('id', id).select('*').single();
    if (err || !data) {
      setError(OVERLAY_SAVE_ERROR);
      return;
    }
    const row = data as unknown as OverlayRow;
    setList((prev) => prev.map((o) => (o.id === id ? row : o)));
    notify();
  }

  async function remove(o: OverlayRow) {
    setError(null);
    const { data, error: err } = await supabase.from('map_overlays').delete().eq('id', o.id).select('id');
    if (err || !data || data.length === 0) {
      setError(OVERLAY_SAVE_ERROR);
      return;
    }
    setList((prev) => prev.filter((x) => x.id !== o.id));
    if (o.image_path) void supabase.storage.from('maps').remove([o.image_path]);
    notify();
  }

  const place = (o: OverlayRow) => {
    setPlacement({
      message: 'Click the map where the center of the overlay goes. Esc to cancel.',
      onCancel: () => setPlacement(null),
      onCell: (col, row) => {
        setPlacement(null);
        void update(o.id, clampOverlayPatch({ x: col + 0.5 - o.w / 2, y: row + 0.5 - o.h / 2 }));
      },
    });
  };

  const draw = (which: OverlayLayer, g: OverlayGeometry): ReactNode => {
    const items = overlaysOf(list, which, now, showHidden && isDm);
    if (items.length === 0) return null;
    return (
      <>
        {items.map((o) => (
          <OverlayDrawing
            key={o.id}
            o={o}
            g={g}
            imageUrl={imageUrl(o)}
            z={which === 'effect' ? EFFECT_Z : FOREGROUND_Z}
            dmHidden={isDm && !o.visible_to_players}
          />
        ))}
      </>
    );
  };

  const numberField = (o: OverlayRow, key: 'x' | 'y' | 'w' | 'h' | 'rotation', label: string, step = 0.5) => (
    <label className="flex flex-col gap-0.5 text-aux text-mist">
      {label}
      <input
        key={`${o.id}-${key}-${o[key]}`}
        type="number"
        step={step}
        defaultValue={o[key]}
        className={compactInputClasses}
        onBlur={(e) => {
          const v = Number(e.target.value);
          const patch = clampOverlayPatch({ [key]: v });
          if (e.target.value !== '' && patch[key] !== undefined && patch[key] !== o[key]) void update(o.id, patch);
        }}
      />
    </label>
  );

  const panel = isDm ? (
    <section aria-labelledby={headingId} className="panel space-y-3 p-4" data-testid="overlays-panel">
      <SectionToggle
        id={headingId}
        title={`Overlays${list.length > 0 ? ` (${list.length})` : ''}`}
        open={open}
        onToggle={toggleOpen}
        controls="overlays-body"
      />
      {open && (
        <div id="overlays-body" className="space-y-3">
          <HelpToggle label="Help: Overlays">
            Foreground is painted above the tokens (a roof, a canopy). An effect is an area under the tokens, and can end by itself. New overlays start hidden from
            players.
          </HelpToggle>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-0.5 text-aux text-mist">
              Layer
              <select className={compactSelectClasses} value={layer} onChange={(e) => setLayer(e.target.value as OverlayLayer)}>
                <option value="effect">Effect (under tokens)</option>
                <option value="foreground">Foreground (over tokens)</option>
              </select>
            </label>
            <label className="flex flex-col gap-0.5 text-aux text-mist">
              Shape
              <select className={compactSelectClasses} value={shape} onChange={(e) => setShape(e.target.value as OverlayShape)}>
                <option value="ellipse">Circle</option>
                <option value="rect">Box</option>
                <option value="image">Image</option>
              </select>
            </label>
          </div>
          {shape === 'image' && (
            <label className="flex flex-col gap-0.5 text-aux text-mist">
              Image (PNG or JPG)
              <input type="file" accept="image/png,image/jpeg" className={fileInputClasses} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </label>
          )}
          <Button size="sm" loading={busy} onClick={() => void add()}>
            {busy ? 'Adding...' : 'Add overlay'}
          </Button>
          {error && <Notice tone="error">{error}</Notice>}
          <ul className="space-y-2">
            {list.map((o) => (
              <li key={o.id} className="rounded border border-line p-2" data-testid="overlay-row">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="min-w-0 flex-1 truncate text-left text-aux font-semibold text-bone"
                    aria-expanded={openId === o.id}
                    onClick={() => setOpenId(openId === o.id ? null : o.id)}
                  >
                    {o.name || (o.shape === 'image' ? 'Image' : o.shape === 'rect' ? 'Box' : 'Circle')}{' '}
                    <span className="font-normal text-mist">{o.layer === 'effect' ? 'effect' : 'foreground'}</span>
                    {o.expires_at && new Date(o.expires_at).getTime() <= now && <span className="ml-1 text-ember">ended</span>}
                  </button>
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-pressed={o.visible_to_players}
                    onClick={() => void update(o.id, { visible_to_players: !o.visible_to_players })}
                  >
                    {o.visible_to_players ? 'Hide' : 'Show'}
                  </Button>
                </div>
                {!o.visible_to_players && <p className="mt-1 text-aux text-ember">Hidden from players.</p>}
                {openId === o.id && (
                  <div className="mt-2 space-y-2">
                    <label className="flex flex-col gap-0.5 text-aux text-mist">
                      Name
                      <input
                        key={`${o.id}-name-${o.name}`}
                        defaultValue={o.name}
                        maxLength={60}
                        className={compactInputClasses}
                        onBlur={(e) => e.target.value !== o.name && void update(o.id, { name: e.target.value.trim().slice(0, 60) })}
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {numberField(o, 'x', 'Left (squares)')}
                      {numberField(o, 'y', 'Top (squares)')}
                      {numberField(o, 'w', 'Width')}
                      {numberField(o, 'h', 'Height')}
                      {numberField(o, 'rotation', 'Rotation (deg)', 15)}
                      <label className="flex flex-col gap-0.5 text-aux text-mist">
                        Opacity
                        <input
                          key={`${o.id}-op-${o.opacity}`}
                          type="range"
                          min={0.05}
                          max={1}
                          step={0.05}
                          defaultValue={o.opacity}
                          className="min-h-11"
                          onPointerUp={(e) => void update(o.id, clampOverlayPatch({ opacity: Number(e.currentTarget.value) }))}
                          onKeyUp={(e) => void update(o.id, clampOverlayPatch({ opacity: Number(e.currentTarget.value) }))}
                        />
                      </label>
                    </div>
                    {o.shape !== 'image' && (
                      <div role="group" aria-label="Color" className="flex flex-wrap gap-1">
                        {OVERLAY_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            aria-label={`Color ${c}`}
                            aria-pressed={o.color.toLowerCase() === c.toLowerCase()}
                            onClick={() => void update(o.id, { color: c })}
                            className="h-9 w-9 rounded border border-line-strong aria-pressed:ring-2 aria-pressed:ring-teal"
                            style={{ background: c }}
                          />
                        ))}
                      </div>
                    )}
                    {o.layer === 'effect' && (
                      <label className="flex flex-col gap-0.5 text-aux text-mist">
                        Ends
                        <select
                          className={compactSelectClasses}
                          value=""
                          onChange={(e) => {
                            const v = e.target.value;
                            if (v === '') return;
                            void update(o.id, { expires_at: v === 'never' ? null : expiryFromMinutes(Number(v), Date.now()) });
                          }}
                        >
                          <option value="">{o.expires_at ? 'Set a new end...' : 'Never (until removed)'}</option>
                          <option value="1">In 1 minute</option>
                          <option value="10">In 10 minutes</option>
                          <option value="60">In 1 hour</option>
                          <option value="never">Never</option>
                        </select>
                      </label>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <Button variant="secondary" size="sm" onClick={() => place(o)}>
                        Place on map
                      </Button>
                      <Button variant="danger" size="sm" onClick={() => void remove(o)}>
                        Remove
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  ) : null;

  return { panel, below: (g: OverlayGeometry) => draw('effect', g), above: (g: OverlayGeometry) => draw('foreground', g) };
}
