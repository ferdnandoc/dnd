'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from '@/lib/database.types';
import type { CompendiumMonsterRow } from '@/lib/compendium';
import { fetchMonstersBySlugs } from '@/lib/compendiumLookup';
import { DIFFICULTY_LABEL, difficultyOf, partyBudget, totalXp } from '@/lib/encounterBudget';
import { partyLevels } from '@/lib/partyLevels';
import {
  DEFAULT_GRID,
  MAX_DRAFT_MONSTERS,
  MAX_DRAFT_NAME,
  MAX_DRAFT_NOTES,
  checkDraftName,
  countBySlug,
  draftSaveError,
  duplicateName,
  parseDraftEntries,
  reconcileEntries,
  reorderDrafts,
  type WantedMonster,
} from '@/lib/preparedDrafts';
import {
  DUPLICATE_FAILED,
  DUPLICATE_NO_MONSTERS,
  adventureDraftName,
  adventureDraftNotes,
  adventureTokenIds,
  duplicateDoneText,
  planAdventureDraft,
  sceneKeyOfMap,
} from '@/lib/adventureDuplicate';
import { Button } from '@/components/ui/Button';
import { SectionToggle } from '@/components/ui/SectionToggle';
import { useCollapsed } from '@/components/ui/useCollapsed';
import { EncounterBudgetPanel } from './EncounterBudgetPanel';
import { MonsterSearch } from './MonsterSearch';

export type PreparedDraft = Database['public']['Tables']['prepared_encounters']['Row'];
type MapInfo = { id: string; name: string; grid_cols: number; grid_rows: number };
type Chosen = { monster: CompendiumMonsterRow; quantity: number };
type EditorValues = { name: string; mapId: string | null; notes: string; hpMode: 'average' | 'rolled'; chosen: Chosen[] };

const MAX_PER_MONSTER = 20;
const field = 'h-11 rounded-md border border-line-strong bg-ink px-2 text-aux text-bone';

/**
 * Prepared encounter drafts (game master only). The draft keeps its monsters in jsonb and puts them on
 * the map as HIDDEN tokens (the game master layer); players see them only when the game master reveals them.
 *
 * `renderStart` is the slot for the Start button, which another change provides (it needs the
 * start function in the database). It is rendered in each card's action row.
 */
export function PreparedDraftsPanel({
  supabase,
  campaignId,
  characterLevels = [],
  isAdmin = false,
  renderStart,
  duplicateRequest = null,
  foldedByDefault = false,
}: {
  supabase: SupabaseClient<Database>;
  campaignId: string;
  characterLevels?: number[];
  isAdmin?: boolean;
  renderStart?: (draft: PreparedDraft) => ReactNode;
  /** "Duplicate as prepared" of an installed adventure encounter. Each request has its own `n`. */
  duplicateRequest?: { adventureEncounterId: string; n: number } | null;
  /** Starts folded (a fight is on); a remembered choice of the game master wins. */
  foldedByDefault?: boolean;
}) {
  const { open: bodyOpen, setOpen: setBodyOpen, toggle: toggleBody } = useCollapsed('my-encounters', !foldedByDefault);
  const [drafts, setDrafts] = useState<PreparedDraft[] | null>(null);
  const [maps, setMaps] = useState<MapInfo[]>([]);
  const [monsters, setMonsters] = useState<Map<string, CompendiumMonsterRow>>(new Map());
  const [editing, setEditing] = useState<'new' | string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [d, m] = await Promise.all([
      supabase.from('prepared_encounters').select('*').eq('campaign_id', campaignId).order('sort_order').order('created_at'),
      supabase.from('maps').select('id, name, grid_cols, grid_rows').eq('campaign_id', campaignId).order('name'),
    ]);
    if (d.error || m.error) {
      setFailed(true);
      return;
    }
    setFailed(false);
    const rows = d.data ?? [];
    setDrafts(rows);
    setMaps(m.data ?? []);
    const slugs = [...new Set(rows.flatMap((r) => parseDraftEntries(r.monsters).map((e) => e.monster_slug)))];
    try {
      setMonsters(await fetchMonstersBySlugs(supabase, slugs));
    } catch {
      // The cards still work without the budget line.
    }
  }, [supabase, campaignId]);

  useEffect(() => {
    void load();
  }, [load]);

  const basis = partyLevels(characterLevels, { count: 4, level: 3 });
  const budget = partyBudget(basis.levels);

  /** Writes a draft (insert when id is null) and rebuilds its hidden tokens. Returns true when saved. */
  async function saveDraft(
    v: EditorValues,
    id: string | null,
    wasMapId: string | null,
    currentMonsters: unknown,
    origin: { col: number; row: number } = { col: 1, row: 1 },
  ): Promise<boolean> {
    const nameCheck = checkDraftName(v.name);
    if (!nameCheck.ok) {
      setMessage(nameCheck.message);
      return false;
    }
    const map = maps.find((m) => m.id === v.mapId) ?? null;
    const dims = map ? { cols: map.grid_cols, rows: map.grid_rows } : DEFAULT_GRID;

    // Tokens already on the map (except the ones this draft owns) are obstacles for placement.
    let linked = new Set<string>();
    if (id) {
      const l = await supabase.from('prepared_encounter_tokens').select('token_id').eq('prepared_encounter_id', id);
      if (l.error) return fail(l.error.message);
      linked = new Set((l.data ?? []).map((r) => r.token_id));
    }
    const occupied: { col: number; row: number; sizeCells: number }[] = [];
    if (map) {
      const t = await supabase.from('tokens').select('id, grid_col, grid_row, size_cells').eq('map_id', map.id);
      if (t.error) return fail(t.error.message);
      for (const r of t.data ?? []) if (!linked.has(r.id)) occupied.push({ col: r.grid_col, row: r.grid_row, sizeCells: r.size_cells });
    }

    const wanted: WantedMonster[] = v.chosen.map((c) => ({
      slug: c.monster.slug,
      name: c.monster.name,
      size: c.monster.size,
      quantity: c.quantity,
    }));
    const { entries, shortfall } = reconcileEntries({
      current: parseDraftEntries(currentMonsters),
      wanted,
      keepPositions: id !== null && wasMapId === v.mapId,
      origin,
      gridCols: dims.cols,
      gridRows: dims.rows,
      occupied,
    });
    if (shortfall > 0) {
      setMessage('Not enough free space on that map for every monster. Pick a bigger map or fewer monsters.');
      return false;
    }

    const fields = { name: nameCheck.name, map_id: v.mapId, notes: v.notes, hp_mode: v.hpMode, monsters: entries as unknown as Json };
    let draftId = id;
    if (id) {
      const { error } = await supabase.from('prepared_encounters').update(fields).eq('id', id);
      if (error) return fail(error.message);
      // No map any more: the hidden tokens leave the board with it.
      if (!v.mapId && linked.size > 0) await supabase.from('tokens').delete().in('id', [...linked]);
    } else {
      const next = Math.max(-1, ...(drafts ?? []).map((d) => d.sort_order)) + 1;
      const { data, error } = await supabase
        .from('prepared_encounters')
        .insert({ ...fields, campaign_id: campaignId, sort_order: next })
        .select('id')
        .single();
      if (error || !data) return fail(error?.message);
      draftId = data.id;
    }
    if (v.mapId && draftId) {
      const { error } = await supabase.rpc('sync_prepared_encounter_tokens', { p_id: draftId });
      if (error) {
        setMessage(`Saved, but the tokens could not be put on the map. ${draftSaveError(error.message)}`);
        await load();
        return true;
      }
    }
    await load();
    return true;
  }

  function fail(raw: string | null | undefined): false {
    setMessage(draftSaveError(raw));
    return false;
  }

  async function onEditorSave(v: EditorValues) {
    setBusy(true);
    setMessage(null);
    const current = editing && editing !== 'new' ? (drafts ?? []).find((d) => d.id === editing) : undefined;
    const ok = await saveDraft(v, current?.id ?? null, current?.map_id ?? null, current?.monsters ?? []);
    setBusy(false);
    if (ok) setEditing(null);
  }

  async function duplicate(d: PreparedDraft) {
    setBusy(true);
    setMessage(null);
    const chosen: Chosen[] = [];
    for (const c of countBySlug(parseDraftEntries(d.monsters))) {
      const monster = monsters.get(c.slug);
      if (!monster) {
        setMessage('A monster of this encounter is not available in the compendium. Edit the encounter first.');
        setBusy(false);
        return;
      }
      chosen.push({ monster, quantity: c.quantity });
    }
    const names = (drafts ?? []).map((x) => x.name);
    await saveDraft({ name: duplicateName(d.name, names), mapId: d.map_id, notes: d.notes, hpMode: d.hp_mode === 'rolled' ? 'rolled' : 'average', chosen }, null, null, []);
    setBusy(false);
  }

  // Copies an encounter of an installed adventure into a new draft. Only reads the adventure data.
  const handledDuplicate = useRef(0);
  useEffect(() => {
    if (!duplicateRequest || drafts === null) return;
    if (duplicateRequest.n === handledDuplicate.current) return;
    handledDuplicate.current = duplicateRequest.n;
    setBodyOpen(true);
    void duplicateFromAdventure(duplicateRequest.adventureEncounterId);
    // duplicateFromAdventure reads the latest state through the closure of this render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duplicateRequest, drafts]);

  async function duplicateFromAdventure(adventureEncounterId: string) {
    setBusy(true);
    setMessage(null);
    setNotice(null);
    try {
      const ae = await supabase
        .from('adventure_encounters')
        .select('install_id, map_id, name, notes_md, token_keys')
        .eq('id', adventureEncounterId)
        .maybeSingle();
      if (ae.error || !ae.data) throw new Error('encounter');
      const objects = await supabase
        .from('adventure_objects')
        .select('object_type, source_key, target_id')
        .eq('install_id', ae.data.install_id)
        .in('object_type', ['scene', 'token']);
      if (objects.error) throw new Error('objects');
      const ids = adventureTokenIds(objects.data ?? [], sceneKeyOfMap(objects.data ?? [], ae.data.map_id), ae.data.token_keys);
      const tokens = ids.length === 0 ? { data: [], error: null } : await supabase.from('tokens').select('monster_slug, grid_col, grid_row').in('id', ids).eq('map_id', ae.data.map_id);
      if (tokens.error) throw new Error('tokens');
      const plan = planAdventureDraft(tokens.data ?? []);
      if (!plan) {
        setMessage(DUPLICATE_NO_MONSTERS);
        return;
      }
      const found = await fetchMonstersBySlugs(supabase, plan.counts.map((c) => c.slug));
      const chosen: Chosen[] = [];
      for (const c of plan.counts) {
        const monster = found.get(c.slug);
        if (!monster) {
          setMessage('A monster of this encounter is not available in the compendium. It cannot be copied.');
          return;
        }
        chosen.push({ monster, quantity: c.quantity });
      }
      const name = adventureDraftName(ae.data.name, (drafts ?? []).map((x) => x.name));
      const ok = await saveDraft(
        { name, mapId: ae.data.map_id, notes: adventureDraftNotes(ae.data.notes_md), hpMode: 'average', chosen },
        null,
        null,
        [],
        plan.origin,
      );
      if (ok) setNotice(duplicateDoneText(name, plan.skipped));
    } catch {
      setMessage(DUPLICATE_FAILED);
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    setMessage(null);
    const { error } = await supabase.from('prepared_encounters').delete().eq('id', id);
    setBusy(false);
    setConfirmDelete(null);
    if (error) setMessage('Could not delete the encounter. Check your connection and try again.');
    await load();
  }

  async function move(id: string, dir: -1 | 1) {
    const list = drafts ?? [];
    const before = new Map(list.map((d) => [d.id, d.sort_order]));
    const changes = reorderDrafts(list.map((d) => d.id), id, dir).filter((r) => before.get(r.id) !== r.sort_order);
    setBusy(true);
    const results = await Promise.all(changes.map((r) => supabase.from('prepared_encounters').update({ sort_order: r.sort_order }).eq('id', r.id)));
    setBusy(false);
    if (results.some((r) => r.error)) setMessage('Could not change the order. Try again.');
    await load();
  }

  const mapName = (id: string | null) => (id ? (maps.find((m) => m.id === id)?.name ?? 'Map not found') : 'No map');

  function cardLine(d: PreparedDraft): string {
    const entries = parseDraftEntries(d.monsters);
    const counted = countBySlug(entries);
    const xp = totalXp(counted.map((c) => ({ cr: monsters.get(c.slug)?.challenge_rating ?? null, quantity: c.quantity })));
    const grade = difficultyOf(xp, budget);
    const count = `${entries.length} monster${entries.length === 1 ? '' : 's'}`;
    return `${mapName(d.map_id)} - ${count} - ${xp} XP - ${DIFFICULTY_LABEL[grade]}`;
  }

  const editingDraft = editing && editing !== 'new' ? (drafts ?? []).find((d) => d.id === editing) : undefined;

  return (
    <section className="space-y-2 rounded-lg border border-line bg-ink p-3" aria-label="My prepared encounters">
      <div className="flex items-center justify-between gap-2">
        <SectionToggle level={2} title="My encounters" open={bodyOpen} onToggle={toggleBody} controls="my-encounters-body" />
        {editing === null && (
          <Button variant="secondary" onClick={() => { setMessage(null); setEditing('new'); setBodyOpen(true); }}>
            New prepared encounter
          </Button>
        )}
      </div>
      <div id="my-encounters-body" className="space-y-2" hidden={!bodyOpen}>
      <p className="text-aux text-mist">
        Monsters of a prepared encounter are placed on its map hidden from players. Reveal them with the usual tools when the time comes.
      </p>

      {failed && <p className="text-aux text-mist">Could not load your prepared encounters. Reload the page to try again.</p>}
      {!failed && drafts === null && <p className="text-aux text-mist">Loading...</p>}

      {editing !== null && drafts !== null && (
        <DraftEditor
          key={editing}
          supabase={supabase}
          isAdmin={isAdmin}
          maps={maps}
          draft={editingDraft ?? null}
          characterLevels={characterLevels}
          busy={busy}
          onCancel={() => { setEditing(null); setMessage(null); }}
          onSave={(v) => void onEditorSave(v)}
        />
      )}

      {editing === null && drafts !== null && drafts.length === 0 && (
        <p className="text-aux text-mist">No prepared encounters yet. Build one before the session.</p>
      )}

      {editing === null && (
        <ul className="space-y-1">
          {(drafts ?? []).map((d, i, all) => (
            <li key={d.id} className="space-y-1 rounded-md border border-line px-2 py-1 text-aux">
              <p className="font-semibold text-bone">{d.name}{d.last_started_at ? <span className="ml-2 text-mist">(used)</span> : null}</p>
              <p className="text-mist">{cardLine(d)}</p>
              {d.notes && <p className="whitespace-pre-wrap text-mist">{d.notes}</p>}
              {confirmDelete === d.id ? (
                <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`Delete ${d.name}`}>
                  <span className="text-ember">Delete this encounter? Its hidden tokens leave the map.</span>
                  <Button loading={busy} onClick={() => void remove(d.id)}>Delete</Button>
                  <Button variant="secondary" disabled={busy} onClick={() => setConfirmDelete(null)}>Cancel</Button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {/* Slot for the Start button (provided by the start function change). */}
                  {renderStart?.(d)}
                  <Button variant="secondary" onClick={() => { setMessage(null); setEditing(d.id); }}>Edit</Button>
                  <Button variant="secondary" disabled={busy} onClick={() => void duplicate(d)}>Duplicate</Button>
                  <Button variant="secondary" disabled={busy || i === 0} aria-label={`Move ${d.name} up`} onClick={() => void move(d.id, -1)}>Up</Button>
                  <Button variant="secondary" disabled={busy || i === all.length - 1} aria-label={`Move ${d.name} down`} onClick={() => void move(d.id, 1)}>Down</Button>
                  <Button variant="secondary" disabled={busy} onClick={() => setConfirmDelete(d.id)}>Delete</Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {notice && <p role="status" className="text-aux text-mist">{notice}</p>}
      {message && <p role="alert" className="text-aux text-danger-soft">{message}</p>}
      </div>
    </section>
  );
}

function DraftEditor({
  supabase,
  isAdmin,
  maps,
  draft,
  characterLevels,
  busy,
  onCancel,
  onSave,
}: {
  supabase: SupabaseClient<Database>;
  isAdmin: boolean;
  maps: MapInfo[];
  draft: PreparedDraft | null;
  characterLevels: number[];
  busy: boolean;
  onCancel: () => void;
  onSave: (v: EditorValues) => void;
}) {
  const [name, setName] = useState(draft?.name ?? '');
  const [mapId, setMapId] = useState<string | null>(draft?.map_id ?? null);
  const [notes, setNotes] = useState(draft?.notes ?? '');
  const [hpMode, setHpMode] = useState<'average' | 'rolled'>(draft?.hp_mode === 'rolled' ? 'rolled' : 'average');
  const [chosen, setChosen] = useState<Chosen[]>([]);
  const [ready, setReady] = useState(draft === null);
  const [loadMessage, setLoadMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!draft) return;
    let cancelled = false;
    const counts = countBySlug(parseDraftEntries(draft.monsters));
    fetchMonstersBySlugs(supabase, counts.map((c) => c.slug))
      .then((found) => {
        if (cancelled) return;
        const next: Chosen[] = [];
        let dropped = 0;
        for (const c of counts) {
          const monster = found.get(c.slug);
          if (monster) next.push({ monster, quantity: c.quantity });
          else dropped += c.quantity;
        }
        setChosen(next);
        if (dropped > 0) setLoadMessage(`${dropped} monster${dropped === 1 ? ' is' : 's are'} no longer in the compendium and will be removed when you save.`);
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setLoadMessage('Could not load the monsters of this encounter. Close and open it again.');
      });
    return () => {
      cancelled = true;
    };
  }, [supabase, draft]);

  const total = chosen.reduce((n, c) => n + c.quantity, 0);

  function add(monster: CompendiumMonsterRow) {
    setChosen((prev) => {
      const at = prev.findIndex((c) => c.monster.slug === monster.slug);
      if (at >= 0) return prev.map((c, i) => (i === at ? { ...c, quantity: Math.min(MAX_PER_MONSTER, c.quantity + 1) } : c));
      return [...prev, { monster, quantity: 1 }];
    });
  }

  function setQuantity(slug: string, raw: string) {
    const n = Math.max(1, Math.min(MAX_PER_MONSTER, Math.trunc(Number(raw)) || 1));
    setChosen((prev) => prev.map((c) => (c.monster.slug === slug ? { ...c, quantity: n } : c)));
  }

  const canSave = ready && name.trim().length > 0 && total <= MAX_DRAFT_MONSTERS && notes.length <= MAX_DRAFT_NOTES;

  return (
    <div className="space-y-3 panel p-3">
      <h3 className="text-body font-semibold">{draft ? 'Edit prepared encounter' : 'New prepared encounter'}</h3>
      <label className="flex flex-col gap-1 text-aux text-mist">
        Name
        <input className={field} value={name} maxLength={MAX_DRAFT_NAME} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-aux text-mist">
        Map
        <select className={field} value={mapId ?? ''} onChange={(e) => setMapId(e.target.value || null)}>
          <option value="">No map yet</option>
          {maps.map((m) => (
            <option key={m.id} value={m.id}>{m.name}</option>
          ))}
        </select>
      </label>
      <p className="text-aux text-mist">
        With a map, the monsters are placed on it hidden from players. Token names are visible to players when the token is shown. Do not put spoilers in names.
      </p>

      <MonsterSearch supabase={supabase} isAdmin={isAdmin} onPick={add} />

      <EncounterBudgetPanel monsters={chosen.map((c) => ({ cr: c.monster.challenge_rating, quantity: c.quantity }))} sheetLevels={characterLevels} />

      <div className="space-y-1">
        <h4 className="text-body font-semibold">Chosen <span className="num">({total}/{MAX_DRAFT_MONSTERS})</span></h4>
        {chosen.length === 0 && <p className="text-aux text-mist">Pick monsters above. Click a monster again to add another.</p>}
        <ul className="space-y-1">
          {chosen.map((c) => (
            <li key={c.monster.slug} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-aux">{c.monster.name}</span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_PER_MONSTER}
                value={c.quantity}
                onChange={(e) => setQuantity(c.monster.slug, e.target.value)}
                aria-label={`Quantity of ${c.monster.name}`}
                className={`${field} num w-16`}
              />
              <Button variant="secondary" aria-label={`Remove ${c.monster.name}`} onClick={() => setChosen((prev) => prev.filter((x) => x.monster.slug !== c.monster.slug))}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
        {total > MAX_DRAFT_MONSTERS && <p className="text-aux text-danger-soft">At most {MAX_DRAFT_MONSTERS} monsters per encounter.</p>}
      </div>

      <label className="flex items-center gap-2 text-aux">
        <span className="text-mist">HP at start:</span>
        <select className={field} value={hpMode} onChange={(e) => setHpMode(e.target.value === 'rolled' ? 'rolled' : 'average')}>
          <option value="average">Average</option>
          <option value="rolled">Rolled</option>
        </select>
      </label>

      <label className="flex flex-col gap-1 text-aux text-mist">
        GM notes (only you can see these notes)
        <textarea
          className="min-h-24 rounded-md border border-line-strong bg-ink p-2 text-aux text-bone"
          value={notes}
          maxLength={MAX_DRAFT_NOTES}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>

      {loadMessage && <p role="alert" className="text-aux text-ember">{loadMessage}</p>}

      <div className="flex flex-wrap gap-2">
        <Button loading={busy} disabled={!canSave} onClick={() => onSave({ name, mapId, notes, hpMode, chosen })}>
          {busy ? 'Saving...' : 'Save'}
        </Button>
        <Button variant="secondary" disabled={busy} onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  );
}
