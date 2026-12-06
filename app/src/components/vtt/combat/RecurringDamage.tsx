'use client';

import { useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { useEncounter } from '@/lib/useEncounter';
import type { CompendiumSpellRow } from '@/lib/compendium';
import type { AbilityKey } from '@/lib/dnd';
import {
  TRIGGER_LABEL,
  buildEffectRow,
  damageSummary,
  dueEffects,
  durationRounds,
  effectLine,
  parseRecurringDamage,
  proposalDice,
  type EffectLike,
  type RecurringParse,
  type RecurringProposal,
  type RecurringTrigger,
  type TurnOwner,
} from '@/lib/recurringDamage';
import { Button } from '@/components/ui/Button';

type Encounter = ReturnType<typeof useEncounter>;

const field = 'min-h-11 rounded-md border border-line-strong bg-ink px-2 text-bone';
const ABILITY_KEYS: AbilityKey[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

function labelOf(encounter: Encounter, id: string | null): string {
  return encounter.combatants.find((c) => c.id === id)?.label ?? 'Unknown';
}

/** Effects that already have a card for the round in progress. */
function rolledThisRound(encounter: Encounter): Set<string> {
  const round = encounter.encounter?.round ?? 0;
  const ids = new Set<string>();
  for (const c of encounter.attacks.cards) {
    if (c.recurring_effect_id && c.recurring_round === round) ids.add(c.recurring_effect_id);
  }
  return ids;
}

function RollButton({ encounter, effect, children }: { encounter: Encounter; effect: EffectLike; children: React.ReactNode }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col gap-1">
      <Button
        variant="secondary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          const r = await encounter.recurring.roll(effect.id);
          setBusy(false);
          setError(r.error);
        }}
      >
        {children}
      </Button>
      {error && (
        <span role="alert" className="text-aux text-danger-soft">
          {error}
        </span>
      )}
    </span>
  );
}

/**
 * GM only. Offered when a turn that has recurring damage begins or ends. The button only rolls on the
 * server and makes a card; the GM confirms full, half or nothing on that card, like any attack.
 */
export function RecurringDuePanel({ encounter }: { encounter: Encounter }) {
  const enc = encounter.encounter;
  const effects = encounter.recurring.effects;
  const rolled = rolledThisRound(encounter);
  const due = useMemo(
    () => dueEffects(effects, { round: enc?.round ?? 0, currentId: enc?.current_combatant_id ?? null }, rolled),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [effects, enc?.round, enc?.current_combatant_id, encounter.attacks.cards],
  );
  if (!enc || due.start.length + due.end.length === 0) return null;
  const rows: { effect: EffectLike; when: string }[] = [
    ...due.start.map((effect) => ({ effect, when: 'Start of turn' })),
    ...due.end.map((effect) => ({ effect, when: 'End of turn: roll before Next turn' })),
  ];
  return (
    <section className="space-y-2 rounded-md border border-ember/60 p-2" aria-label="Recurring damage due" data-testid="recurring-due">
      <h3 className="text-body font-semibold text-ember">Recurring damage due</h3>
      <ul className="space-y-2">
        {rows.map(({ effect, when }) => (
          <li key={effect.id} className="flex flex-wrap items-center gap-2">
            <span className="text-bone">
              <strong className="font-semibold">{labelOf(encounter, effect.target_combatant_id)}</strong>: {effect.label}, {damageSummary(effect.damage)}
              <span className="text-mist"> ({when})</span>
            </span>
            <RollButton encounter={encounter} effect={effect}>
              Roll damage
            </RollButton>
          </li>
        ))}
      </ul>
      <p className="text-aux text-mist">Rolling makes a card below. No damage is applied until you confirm it there.</p>
    </section>
  );
}

function EffectsList({ encounter }: { encounter: Encounter }) {
  const [message, setMessage] = useState<string | null>(null);
  const round = encounter.encounter?.round ?? 0;
  const rolled = rolledThisRound(encounter);
  const effects = encounter.recurring.effects;
  if (effects.length === 0) return <p className="text-aux text-mist">No recurring effects.</p>;
  return (
    <>
      <ul className="space-y-2">
        {effects.map((e) => (
          <li key={e.id} className="flex flex-wrap items-center gap-2">
            <span className="text-aux text-bone">
              <strong className="font-semibold">{labelOf(encounter, e.target_combatant_id)}</strong>: {effectLine(e, round)}
              {e.turn_owner === 'source' ? ` (on ${labelOf(encounter, e.source_combatant_id)}'s turn)` : ''}
            </span>
            {round >= 1 && !rolled.has(e.id) && (
              <RollButton encounter={encounter} effect={e}>
                {e.trigger === 'enter' ? 'Entered the area: roll' : 'Roll now'}
              </RollButton>
            )}
            <Button
              variant="secondary"
              onClick={async () => setMessage((await encounter.recurring.end(e.id)).error)}
              aria-label={`End ${e.label} on ${labelOf(encounter, e.target_combatant_id)}`}
            >
              End effect
            </Button>
          </li>
        ))}
      </ul>
      {message && (
        <p role="alert" className="text-aux text-danger-soft">
          {message}
        </p>
      )}
    </>
  );
}

type FormState = {
  target: string;
  source: string;
  label: string;
  dice: string;
  type: string;
  trigger: RecurringTrigger;
  owner: TurnOwner;
  rounds: string;
  uses: string;
  saveOn: boolean;
  ability: AbilityKey;
  dc: string;
  half: boolean;
  ends: boolean;
};

const EMPTY: FormState = {
  target: '',
  source: '',
  label: '',
  dice: '',
  type: '',
  trigger: 'start',
  owner: 'target',
  rounds: '10',
  uses: '',
  saveOn: false,
  ability: 'dex',
  dc: '',
  half: true,
  ends: false,
};

function AddEffect({ encounter }: { encounter: Encounter }) {
  const supabase = useMemo(() => createClient(), []);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CompendiumSpellRow[] | null>(null);
  const [spell, setSpell] = useState<CompendiumSpellRow | null>(null);
  const [parse, setParse] = useState<RecurringParse | null>(null);
  const [proposal, setProposal] = useState<RecurringProposal | null>(null);
  const [slot, setSlot] = useState('');
  const [form, setForm] = useState<FormState>(EMPTY);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));

  async function search() {
    const q = query.trim();
    if (q === '') return;
    const r = await supabase
      .from('compendium_spells')
      .select('*')
      .ilike('name', `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`)
      .limit(6);
    setResults(r.error ? [] : ((r.data ?? []) as CompendiumSpellRow[]));
  }

  function choose(p: RecurringProposal, s: CompendiumSpellRow, rounds: number | null, slotText: string) {
    const slotLevel = slotText === '' ? null : Number(slotText);
    setProposal(p);
    setForm((f) => ({
      ...f,
      label: s.name,
      dice: proposalDice(p, slotLevel !== null && Number.isInteger(slotLevel) ? slotLevel : null),
      type: p.damageType,
      trigger: p.trigger,
      owner: p.turnOwner,
      rounds: String(rounds ?? (p.uses ? 2 : 10)),
      uses: p.uses ? String(p.uses) : '',
      saveOn: p.save !== null,
      ability: p.save?.ability ?? f.ability,
      half: p.save?.halfOnSave ?? true,
      ends: p.save?.ends ?? false,
    }));
  }

  function pickSpell(s: CompendiumSpellRow) {
    const parsed = parseRecurringDamage({ description: s.description, higher_levels: s.higher_levels, duration: s.duration });
    setSpell(s);
    setParse(parsed);
    setResults(null);
    setMessage(null);
    const lvl = s.level > 0 ? String(s.level) : '';
    setSlot(lvl);
    if (parsed.status === 'ok') choose(parsed.proposals[0], s, parsed.durationRounds, lvl);
    else {
      setProposal(null);
      setForm((f) => ({ ...f, label: s.name, rounds: String(durationRounds(s.duration) ?? 10) }));
    }
  }

  async function save() {
    const enc = encounter.encounter;
    if (!enc) return;
    if (form.target === '') return setMessage('Choose who suffers the effect.');
    const dc = Number(form.dc);
    const built = buildEffectRow({
      targetId: form.target,
      sourceId: form.source === '' ? null : form.source,
      label: form.label,
      dice: form.dice,
      damageType: form.type,
      trigger: form.trigger,
      turnOwner: form.owner,
      rounds: Number(form.rounds),
      currentRound: enc.round,
      uses: form.uses.trim() === '' ? null : Number(form.uses),
      save: form.saveOn ? { ability: form.ability, dc, ends: form.ends, halfOnSave: form.half } : null,
    });
    if ('error' in built) return setMessage(built.error);
    setBusy(true);
    const r = await encounter.recurring.add(built.row);
    setBusy(false);
    setMessage(r.error);
    if (!r.error) {
      setForm({ ...EMPTY, target: form.target });
      setSpell(null);
      setParse(null);
      setProposal(null);
    }
  }

  return (
    <form
      className="space-y-2 rounded-md border border-line p-2"
      aria-label="Add recurring effect"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <p className="text-aux text-mist">Read a spell to fill the form, or fill it by hand. Nothing rolls until its turn comes.</p>
      <div className="flex flex-wrap items-center gap-2">
        <input
          aria-label="Spell name"
          className={`${field} w-44`}
          value={query}
          placeholder="Spell name"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void search();
            }
          }}
        />
        <Button type="button" variant="secondary" onClick={() => void search()}>
          Read spell
        </Button>
      </div>
      {results && (
        <ul className="flex flex-wrap gap-1" aria-label="Spell results">
          {results.length === 0 && <li className="text-aux text-mist">No spell found.</li>}
          {results.map((s) => (
            <li key={s.id}>
              <button type="button" className="min-h-11 rounded-md border border-line-strong bg-slate px-2 text-aux hover:bg-slate-hover" onClick={() => pickSpell(s)}>
                {s.name}
                {s.edition ? ` (${s.edition})` : ''}
              </button>
            </li>
          ))}
        </ul>
      )}
      {spell && parse?.status === 'none' && <p className="text-aux text-ember">{spell.name} has no turn trigger in its text. Fill the form by hand if you need one.</p>}
      {spell && parse?.status === 'refused' && (
        <p role="alert" className="text-aux text-ember">
          Not sure how to read {spell.name}: {parse.reason} Fill the form by hand.
        </p>
      )}
      {spell && parse?.status === 'ok' && (
        <div className="space-y-1">
          {parse.proposals.length > 1 && (
            <div role="group" aria-label="Which trigger" className="flex flex-wrap gap-1">
              {parse.proposals.map((p, i) => (
                <button
                  key={i}
                  type="button"
                  aria-pressed={proposal === p}
                  onClick={() => choose(p, spell, parse.durationRounds, slot)}
                  className={`min-h-11 rounded-md border px-2 text-aux ${proposal === p ? 'border-teal bg-teal font-semibold text-ink' : 'border-line-strong bg-slate hover:bg-slate-hover'}`}
                >
                  {p.dice} {p.damageType}, {TRIGGER_LABEL[p.trigger]}
                  {p.turnOwner === 'source' ? ' (caster)' : ''}
                </button>
              ))}
            </div>
          )}
          {proposal && <p className="text-aux text-mist">From the text: &ldquo;{proposal.evidence}&rdquo;</p>}
          {parse.warnings.map((w) => (
            <p key={w} className="text-aux text-ember">
              {w}
            </p>
          ))}
          {proposal?.perSlot && (
            <label className="flex items-center gap-2 text-aux text-bone">
              Slot level
              <input
                className={`${field} num w-16`}
                inputMode="numeric"
                value={slot}
                onChange={(e) => {
                  setSlot(e.target.value);
                  const n = Number(e.target.value);
                  if (e.target.value.trim() !== '' && Number.isInteger(n) && n >= 0 && n <= 9) set({ dice: proposalDice(proposal, n) });
                }}
              />
            </label>
          )}
        </div>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-aux text-bone">
          Suffers it
          <select className={field} value={form.target} onChange={(e) => set({ target: e.target.value })}>
            <option value="">Choose</option>
            {encounter.combatants.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-aux text-bone">
          Caster
          <select className={field} value={form.source} onChange={(e) => set({ source: e.target.value })}>
            <option value="">None</option>
            {encounter.combatants.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-aux text-bone">
          Name
          <input className={field} value={form.label} onChange={(e) => set({ label: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1 text-aux text-bone">
          Damage dice
          <input className={`${field} num`} value={form.dice} placeholder="2d6" onChange={(e) => set({ dice: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1 text-aux text-bone">
          Damage type
          {proposal && proposal.typeOptions.length > 1 ? (
            <select className={field} value={form.type} onChange={(e) => set({ type: e.target.value })}>
              {proposal.typeOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          ) : (
            <input className={field} value={form.type} placeholder="fire" onChange={(e) => set({ type: e.target.value })} />
          )}
        </label>
        <label className="flex flex-col gap-1 text-aux text-bone">
          When
          <select
            className={field}
            value={form.trigger}
            onChange={(e) => set({ trigger: e.target.value as RecurringTrigger, owner: e.target.value === 'enter' ? 'target' : form.owner })}
          >
            {(Object.keys(TRIGGER_LABEL) as RecurringTrigger[]).map((t) => (
              <option key={t} value={t}>
                {TRIGGER_LABEL[t]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-aux text-bone">
          Whose turn
          <select className={field} value={form.owner} disabled={form.trigger === 'enter'} onChange={(e) => set({ owner: e.target.value as TurnOwner })}>
            <option value="target">The one who suffers it</option>
            <option value="source">The caster</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-aux text-bone">
          Rounds
          <input className={`${field} num`} inputMode="numeric" value={form.rounds} onChange={(e) => set({ rounds: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1 text-aux text-bone">
          Times (empty: until it ends)
          <input className={`${field} num`} inputMode="numeric" value={form.uses} onChange={(e) => set({ uses: e.target.value })} />
        </label>
      </div>
      <label className="flex items-center gap-2 text-aux text-bone">
        <input type="checkbox" checked={form.saveOn} onChange={(e) => set({ saveOn: e.target.checked })} />
        Each trigger allows a saving throw
      </label>
      {form.saveOn && (
        <div className="flex flex-wrap items-center gap-2 text-aux text-bone">
          <select aria-label="Save ability" className={field} value={form.ability} onChange={(e) => set({ ability: e.target.value as AbilityKey })}>
            {ABILITY_KEYS.map((a) => (
              <option key={a} value={a}>
                {a.toUpperCase()}
              </option>
            ))}
          </select>
          <input aria-label="Save DC" className={`${field} num w-20`} inputMode="numeric" placeholder="DC" value={form.dc} onChange={(e) => set({ dc: e.target.value })} />
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={form.half} onChange={(e) => set({ half: e.target.checked })} />
            Half on success
          </label>
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={form.ends} onChange={(e) => set({ ends: e.target.checked })} />
            Success ends it
          </label>
        </div>
      )}
      <Button type="submit" disabled={busy}>
        Add effect
      </Button>
      {message && (
        <p role="alert" className="text-aux text-danger-soft">
          {message}
        </p>
      )}
    </form>
  );
}

/** GM only: the effects of the fight, and the form that adds one. */
export function RecurringEffectsPanel({ encounter }: { encounter: Encounter }) {
  const [open, setOpen] = useState(false);
  const count = encounter.recurring.effects.length;
  return (
    <section className="space-y-2" aria-label="Recurring effects">
      <Button variant="secondary" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        Recurring damage{count > 0 ? ` (${count})` : ''}
      </Button>
      {open && (
        <div className="space-y-2">
          <EffectsList encounter={encounter} />
          <AddEffect encounter={encounter} />
        </div>
      )}
    </section>
  );
}

/** Players see their own effects in plain words: no hit points, no AC, nothing the GM keeps secret. */
export function PlayerEffects({ encounter }: { encounter: Encounter }) {
  const round = encounter.encounter?.round ?? 0;
  const mine = encounter.recurring.effects.filter((e) => encounter.combatants.some((c) => c.id === e.target_combatant_id));
  if (mine.length === 0) return null;
  return (
    <section className="space-y-1" aria-label="Recurring effects">
      <h3 className="text-body font-semibold">Recurring effects</h3>
      <ul className="space-y-1 text-aux text-bone">
        {mine.map((e) => (
          <li key={e.id}>
            <strong className="font-semibold">{labelOf(encounter, e.target_combatant_id)}</strong>: {effectLine(e, round)}
          </li>
        ))}
      </ul>
    </section>
  );
}
