'use client';

import { EncounterBudgetPanel } from './EncounterBudgetPanel';
import { MonsterSearch } from './MonsterSearch';
import { useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from '@/lib/database.types';
import type { CompendiumMonsterRow } from '@/lib/compendium';
import { tokenCellsForSize } from '@/lib/compendium';
import { fetchMonstersBySlugs } from '@/lib/compendiumLookup';
import { averageHitPoints, cryptoRng, nextMonsterLabels, placeTokens, rollHitPoints } from '@/lib/combat';
import type { TokenRow } from '@/lib/types';
import { parseDraftEntries } from '@/lib/preparedDrafts';
import { REINFORCEMENT_HELP, draftToWanted, mergeChosen } from '@/lib/reinforcements';
import { BUILD_HELP, HIDDEN_MONSTERS_NOTE, builderSaveError } from '@/lib/combatFlow';
import { Button } from '@/components/ui/Button';

const MONSTER_COLOR = '#dc2626';
const MAX_PER_MONSTER = 20;
const MAX_TOTAL = 50;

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
  reinforcement = false,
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
  /** Receives the ids of the combatants the database created (empty when it returned none). */
  onCreated: (combatantIds: string[]) => void;
  /** Adds monsters to a combat in progress: the caller rolls their initiative, and they can come from a prepared encounter. */
  reinforcement?: boolean;
  /** A monster to put on the list as soon as the builder shows (from the compendium panel). Each request has its own `n`. */
  addRequest?: { slug: string; n: number } | null;
  /** Site admins get a link to the compendium when it is empty. */
  isAdmin?: boolean;
  /** Levels of the campaign characters, for the budget. */
  characterLevels?: number[];
}) {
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

  /** Puts the monsters of a prepared encounter on the list. The draft itself is not touched. */
  async function addFromDraft(monstersJson: unknown): Promise<void> {
    setMessage(null);
    const draftEntries = parseDraftEntries(monstersJson);
    try {
      const found = await fetchMonstersBySlugs(supabase, [...new Set(draftEntries.map((e) => e.monster_slug))]);
      const { chosen, missing } = draftToWanted(draftEntries, found);
      setEntries((prev) => mergeChosen(prev, chosen, MAX_PER_MONSTER));
      if (missing > 0) setMessage(`${missing} monster${missing === 1 ? ' is' : 's are'} no longer in the compendium and was left out.`);
    } catch {
      setMessage('Could not load the monsters of that encounter.');
    }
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
    let createdIds: string[] = [];
    try {
      const { data, error } = await supabase.rpc('add_encounter_monsters', { p_map_id: mapId, p_monsters: payload });
      if (Array.isArray(data)) createdIds = data.filter((x): x is string => typeof x === 'string');
      if (error) failure = builderSaveError(error.message, typeof navigator === 'undefined' || navigator.onLine);
    } catch (e) {
      failure = builderSaveError(e instanceof Error ? e.message : null, typeof navigator === 'undefined' || navigator.onLine);
    }
    setBusy(false);
    if (failure) {
      setMessage(failure);
      return;
    }
    onCreated(createdIds);
    onClose();
  }

  return (
    <div className="space-y-3 panel p-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-section">{reinforcement ? 'Add reinforcements' : 'Build encounter'}</h2>
        <Button variant="secondary" onClick={onClose} aria-label="Close encounter builder">
          Close
        </Button>
      </div>
      <p className="text-aux text-mist">{reinforcement ? REINFORCEMENT_HELP : BUILD_HELP}</p>

      {stage === 'pick' && (
        <>
          <MonsterSearch supabase={supabase} isAdmin={isAdmin} onPick={addMonster} />
          {reinforcement && <DraftSource supabase={supabase} onAdd={addFromDraft} />}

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

/** Picker of the prepared encounters of the game master (reinforcement mode only). */
function DraftSource({ supabase, onAdd }: { supabase: SupabaseClient<Database>; onAdd: (monsters: unknown) => Promise<void> }) {
  const [drafts, setDrafts] = useState<{ id: string; name: string; monsters: Json }[] | null>(null);
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from('prepared_encounters')
      .select('id, name, monsters')
      .order('sort_order')
      .order('created_at')
      .then(({ data, error }) => {
        if (!cancelled) setDrafts(error ? [] : (data ?? []));
      });
    return () => {
      cancelled = true;
    };
  }, [supabase]);

  if (!drafts || drafts.length === 0) return null;
  const chosen = drafts.find((d) => d.id === pick);
  return (
    <div className="flex flex-wrap items-center gap-2 text-aux">
      <label className="flex items-center gap-2">
        <span className="text-mist">From a prepared encounter:</span>
        <select className={field} value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">Choose...</option>
          {drafts.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
      </label>
      <Button
        variant="secondary"
        disabled={!chosen || busy}
        onClick={async () => {
          if (!chosen) return;
          setBusy(true);
          await onAdd(chosen.monsters);
          setBusy(false);
        }}
      >
        Add its monsters
      </Button>
    </div>
  );
}
