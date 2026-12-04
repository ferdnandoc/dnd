'use client';

import { EncounterBudgetPanel } from './EncounterBudgetPanel';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from '@/lib/database.types';
import type { CompendiumMonsterRow } from '@/lib/compendium';
import { tokenCellsForSize } from '@/lib/compendium';
import { fetchMonstersBySlugs, searchMonsters } from '@/lib/compendiumLookup';
import { averageHitPoints, cryptoRng, nextMonsterLabels, placeTokens, rollHitPoints } from '@/lib/combat';
import type { TokenRow } from '@/lib/types';
import { BUILD_HELP, HIDDEN_MONSTERS_NOTE, builderSaveError, emptySearchMessage } from '@/lib/combatFlow';
import { Button } from '@/components/ui/Button';

const MONSTER_COLOR = '#dc2626';
const MAX_PER_MONSTER = 20;
const MAX_TOTAL = 50;

const CR_OPTIONS: { label: string; value: number | null }[] = [
  { label: 'All', value: null },
  { label: '1/4', value: 0.25 },
  { label: '1/2', value: 0.5 },
  ...Array.from({ length: 30 }, (_, i) => ({ label: String(i + 1), value: i + 1 })),
];

const field = 'h-11 rounded-md border border-line-strong bg-ink px-2 text-aux text-bone';

type Entry = { monster: CompendiumMonsterRow; quantity: number };
type PreviewRow = {
  slug: string;
  label: string;
  hp: number;
  col: number;
  row: number;
};
type Stage = 'pick' | 'placing' | 'preview';


export function EncounterBuilder({
  supabase,
  mapId,
  tokens,
  gridDims,
  setPlacement,
  onClose,
  onCreated,
  addRequest,
  isAdmin = false,
  characterLevels = [],
}: {
  supabase: SupabaseClient<Database>;
  mapId: string;
  tokens: TokenRow[];
  gridDims: { cols: number; rows: number };
  setPlacement: (p: { onCell: (col: number, row: number) => void; onCancel: () => void } | null) => void;
  onClose: () => void;
  onCreated: () => void;
  /** A monster to put on the list as soon as the builder shows (from the compendium panel). Each request has its own `n`. */
  addRequest?: { slug: string; n: number } | null;
  /** Site admins get a link to the compendium when it is empty. */
  isAdmin?: boolean;
  /** Levels of the campaign characters, for the budget. */
  characterLevels?: number[];
}) {
  const [query, setQuery] = useState('');
  const [maxCr, setMaxCr] = useState<number | null>(null);
  const [results, setResults] = useState<CompendiumMonsterRow[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [hpMode, setHpMode] = useState<'average' | 'rolled'>('average');
  const [visible, setVisible] = useState(false);
  const [stage, setStage] = useState<Stage>('pick');
  const [preview, setPreview] = useState<PreviewRow[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Latest values for the callbacks handed to the board (clicked later).
  const latest = useRef({ entries, hpMode, tokens, gridDims });
  latest.current = { entries, hpMode, tokens, gridDims };

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(
      async () => {
        setSearching(true);
        try {
          const rows = await searchMonsters(supabase, { query, maxCr });
          if (cancelled) return;
          setResults(rows);
          setSearchError(null);
        } catch {
          if (!cancelled) setSearchError('Could not search the compendium. Check your connection and change the search to try again.');
        } finally {
          if (!cancelled) setSearching(false);
        }
      },
      query ? 250 : 0,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [supabase, query, maxCr]);

  const handledRequest = useRef(0);
  useEffect(() => {
    if (!addRequest || addRequest.n === handledRequest.current) return;
    handledRequest.current = addRequest.n;
    // No cancel flag: the request is marked handled above, and Strict Mode's
    // first effect run must still finish its own add.
    fetchMonstersBySlugs(supabase, [addRequest.slug])
      .then((map) => {
        const monster = map.get(addRequest.slug);
        if (monster) addMonster(monster);
        else setMessage('That monster is not available in this campaign.');
      })
      .catch(() => setMessage('Could not load that monster.'));
    // addMonster only uses functional state updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addRequest, supabase]);

  // Leaving the builder must never leave the board stuck in placement mode.
  useEffect(() => () => setPlacement(null), [setPlacement]);

  const empty = emptySearchMessage({ query, maxCr, isAdmin });
  const total = entries.reduce((n, e) => n + e.quantity, 0);

  function addMonster(monster: CompendiumMonsterRow) {
    setMessage(null);
    setEntries((prev) => {
      const at = prev.findIndex((e) => e.monster.slug === monster.slug);
      if (at >= 0) {
        return prev.map((e, i) => (i === at ? { ...e, quantity: Math.min(MAX_PER_MONSTER, e.quantity + 1) } : e));
      }
      return [...prev, { monster, quantity: 1 }];
    });
  }

  function setQuantity(slug: string, raw: string) {
    const n = Math.max(1, Math.min(MAX_PER_MONSTER, Math.trunc(Number(raw)) || 1));
    setEntries((prev) => prev.map((e) => (e.monster.slug === slug ? { ...e, quantity: n } : e)));
  }

  function removeEntry(slug: string) {
    setEntries((prev) => prev.filter((e) => e.monster.slug !== slug));
  }

  function cancelPlacement() {
    setPlacement(null);
    setStage('pick');
  }

  function startPlacing() {
    setMessage(null);
    setStage('placing');
    setPlacement({ onCell: handleCell, onCancel: cancelPlacement });
  }

  function handleCell(col: number, row: number) {
    const { entries: list, hpMode: mode, tokens: current, gridDims: dims } = latest.current;
    setPlacement(null);
    const occupied = current.map((t) => ({ col: t.grid_col, row: t.grid_row, sizeCells: t.size_cells }));
    const labels = current.map((t) => t.label);
    const rows: PreviewRow[] = [];
    for (const { monster, quantity } of list) {
      const average = averageHitPoints(monster);
      if (average === null) {
        setMessage(`${monster.name} has no hit points in the compendium.`);
        setStage('pick');
        return;
      }
      const sizeCells = tokenCellsForSize(monster.size);
      const spots = placeTokens({
        origin: { col, row },
        count: quantity,
        sizeCells,
        gridCols: dims.cols,
        gridRows: dims.rows,
        occupied,
      });
      if (spots.length < quantity) {
        setMessage('Not enough free space near that cell.');
        setStage('pick');
        return;
      }
      const names = nextMonsterLabels(monster.name, quantity, labels);
      spots.forEach((spot, i) => {
        occupied.push({ col: spot.col, row: spot.row, sizeCells });
        labels.push(names[i]);
        const hp = mode === 'rolled' ? (rollHitPoints(monster.hit_dice, average, cryptoRng) ?? average) : average;
        rows.push({ slug: monster.slug, label: names[i], hp, col: spot.col, row: spot.row });
      });
    }
    setPreview(rows);
    setStage('preview');
  }

  async function confirm() {
    setBusy(true);
    setMessage(null);
    const payload: Json = preview.map((p) => ({
      monster_slug: p.slug,
      label: p.label,
      grid_col: p.col,
      grid_row: p.row,
      hp_max: p.hp,
      visible_to_players: visible,
      color: MONSTER_COLOR,
    }));
    let failure: string | null = null;
    try {
      const { error } = await supabase.rpc('add_encounter_monsters', { p_map_id: mapId, p_monsters: payload });
      if (error) failure = builderSaveError(error.message, typeof navigator === 'undefined' || navigator.onLine);
    } catch (e) {
      failure = builderSaveError(e instanceof Error ? e.message : null, typeof navigator === 'undefined' || navigator.onLine);
    }
    setBusy(false);
    if (failure) {
      setMessage(failure);
      return;
    }
    onCreated();
    onClose();
  }

  return (
    <div className="space-y-3 panel p-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-section">Build encounter</h2>
        <Button variant="secondary" onClick={onClose} aria-label="Close encounter builder">
          Close
        </Button>
      </div>
      <p className="text-aux text-mist">{BUILD_HELP}</p>

      {stage === 'pick' && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search monsters"
              aria-label="Search monsters"
              className={`${field} min-w-0 flex-1`}
            />
            <label className="flex items-center gap-1 text-aux text-mist">
              Max CR
              <select
                className={field}
                value={maxCr === null ? '' : String(maxCr)}
                onChange={(e) => setMaxCr(e.target.value === '' ? null : Number(e.target.value))}
              >
                {CR_OPTIONS.map((o) => (
                  <option key={o.label} value={o.value === null ? '' : String(o.value)}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <ul className="max-h-48 space-y-1 overflow-y-auto" aria-busy={searching}>
            {results.map((m) => (
              <li key={m.slug}>
                <button
                  type="button"
                  className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md border border-line bg-ink px-3 text-left text-aux hover:bg-slate-hover"
                  onClick={() => addMonster(m)}
                >
                  <span className="truncate">{m.name}</span>
                  <span className="num shrink-0 text-mist">
                    CR {m.challenge_rating ?? '?'} - {m.size}
                  </span>
                </button>
              </li>
            ))}
            {!searching && results.length === 0 && !searchError && (
              <li className="text-aux text-mist">
                {empty.text}
                {empty.adminLink && (
                  <>
                    {' '}
                    <Link href="/admin/compendium" className="text-teal underline">
                      Import monsters in the compendium admin
                    </Link>
                    .
                  </>
                )}
              </li>
            )}
          </ul>
          {searchError && <p role="alert" className="text-aux text-danger-soft">{searchError}</p>}

          <EncounterBudgetPanel monsters={entries.map((e) => ({ cr: e.monster.challenge_rating, quantity: e.quantity }))} sheetLevels={characterLevels} />

          <div className="space-y-1">
            <h3 className="text-body font-semibold">Chosen <span className="num">({total}/{MAX_TOTAL})</span></h3>
            {entries.length === 0 && <p className="text-aux text-mist">Pick monsters above. Click a monster again to add another.</p>}
            <ul className="space-y-1">
              {entries.map((e) => (
                <li key={e.monster.slug} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-aux">{e.monster.name}</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={MAX_PER_MONSTER}
                    value={e.quantity}
                    onChange={(ev) => setQuantity(e.monster.slug, ev.target.value)}
                    aria-label={`Quantity of ${e.monster.name}`}
                    className={`${field} num w-16`}
                  />
                  <Button variant="secondary" onClick={() => removeEntry(e.monster.slug)} aria-label={`Remove ${e.monster.name}`}>
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-aux">
            <label className="flex items-center gap-2">
              <span className="text-mist">HP:</span>
              <select
                className={field}
                value={hpMode}
                onChange={(e) => setHpMode(e.target.value === 'rolled' ? 'rolled' : 'average')}
              >
                <option value="average">Average</option>
                <option value="rolled">Rolled</option>
              </select>
            </label>
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                className="h-5 w-5"
                checked={visible}
                aria-describedby="builder-visibility-note"
                onChange={(e) => setVisible(e.target.checked)}
              />
              Visible to players
            </label>
          </div>
          <p id="builder-visibility-note" className={`text-aux ${visible ? 'text-teal' : 'text-ember'}`}>
            {visible ? 'Players will see these monsters as soon as you add them.' : HIDDEN_MONSTERS_NOTE}
          </p>

          <Button disabled={total === 0 || total > MAX_TOTAL} onClick={startPlacing} className="w-full sm:w-auto">
            Place on map
          </Button>
          {total > MAX_TOTAL && <p className="text-aux text-danger-soft">At most {MAX_TOTAL} monsters at a time.</p>}
        </>
      )}

      {stage === 'placing' && (
        <div className="space-y-2">
          <p className="text-aux text-bone">Click a cell on the map to place the monsters. Esc goes back to the list.</p>
          <Button variant="secondary" onClick={cancelPlacement}>
            Back to the list
          </Button>
        </div>
      )}

      {stage === 'preview' && (
        <div className="space-y-2">
          <ul className="max-h-48 space-y-1 overflow-y-auto text-aux">
            {preview.map((p) => (
              <li key={p.label} className="flex justify-between gap-2 rounded-md border border-line bg-ink px-3 py-2">
                <span className="truncate">{p.label}</span>
                <span className="num shrink-0 text-ember">
                  HP {p.hp} - col {p.col + 1}, row {p.row + 1}
                </span>
              </li>
            ))}
          </ul>
          <p className={`text-aux ${visible ? 'text-teal' : 'text-ember'}`}>{visible ? 'Visible to players.' : HIDDEN_MONSTERS_NOTE}</p>
          <div className="flex flex-wrap gap-2">
            <Button loading={busy} onClick={() => void confirm()}>
              {busy ? 'Adding...' : 'Add to map'}
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => {
                setPreview([]);
                startPlacing();
              }}
            >
              Pick another spot
            </Button>
          </div>
        </div>
      )}

      {message && (
        <p role="alert" className="text-aux text-danger-soft">
          {message}
        </p>
      )}
    </div>
  );
}
