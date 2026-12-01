'use client';

import { useState } from 'react';
import { adjustDamage, previewDamage, previewHealing, type DamageOverride } from '@/lib/combat';
import type { CombatantView, useEncounter } from '@/lib/useEncounter';
import { ConditionPicker } from './ConditionPicker';

const DAMAGE_TYPES = [
  'acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic',
  'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder',
];
const OVERRIDES: { key: Exclude<DamageOverride, 'auto'>; label: string }[] = [
  { key: 'normal', label: 'Normal' },
  { key: 'resist', label: 'Resist' },
  { key: 'vulnerable', label: 'Vulnerable' },
  { key: 'immune', label: 'Immune' },
];
const APPLIED_LABEL = {
  normal: 'normal',
  resisted: 'resisted',
  vulnerable: 'vulnerable',
  resisted_vulnerable: 'resisted, vulnerable',
  immune: 'immune',
} as const;

const input = 'h-10 rounded bg-zinc-800 px-2 tabular-nums';
const btn = 'min-h-10 rounded bg-zinc-700 px-3 text-sm hover:bg-zinc-600 disabled:opacity-40';

function parseAmount(text: string): number | null {
  const n = Number(text);
  return text.trim() !== '' && Number.isInteger(n) && n >= 0 && n <= 100000 ? n : null;
}

export function CombatantPanel({
  encounter,
  combatant: c,
  statblockOpen,
  onToggleStatblock,
}: {
  encounter: ReturnType<typeof useEncounter>;
  combatant: CombatantView;
  statblockOpen: boolean;
  onToggleStatblock: () => void;
}) {
  const [dmg, setDmg] = useState('');
  const [dmgType, setDmgType] = useState('');
  const [override, setOverride] = useState<DamageOverride>('auto');
  const [heal, setHeal] = useState('');
  const [temp, setTemp] = useState('');
  const [hpForm, setHpForm] = useState({ hp: '', max: '', ac: '' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const amount = parseAmount(dmg);
  const adjusted = amount === null ? null : adjustDamage(amount, dmgType || null, c.defenses, override);
  const dmgPreview = c.hp && adjusted ? previewDamage({ current: c.hp.current, temp: c.hp.temp }, adjusted.amount) : null;
  const healAmount = parseAmount(heal);
  const healPreview = c.hp && healAmount !== null ? previewHealing({ current: c.hp.current, max: c.hp.max }, healAmount) : null;

  async function run(fn: () => Promise<{ error: string | null }>, after?: () => void) {
    setBusy(true);
    const r = await fn();
    setBusy(false);
    setMessage(r.error);
    if (!r.error) after?.();
  }

  const stats = hpForm.hp !== '' || hpForm.max !== '' ? hpForm : { hp: String(c.hp?.current ?? ''), max: String(c.hp?.max ?? ''), ac: hpForm.ac };
  const acValue = hpForm.ac !== '' ? hpForm.ac : c.ac === null ? '' : String(c.ac);

  return (
    <section className="space-y-3 rounded border border-zinc-800 bg-zinc-900 p-3 text-sm" aria-label={`Combatant ${c.label}`}>
      <h3 className="font-semibold">{c.label}</h3>
      {c.hp ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-14">Damage</span>
            <input className={`${input} w-20`} inputMode="numeric" aria-label="Damage amount" value={dmg} onChange={(e) => setDmg(e.target.value)} />
            <select className={input} aria-label="Damage type" value={dmgType} onChange={(e) => setDmgType(e.target.value)}>
              <option value="">type</option>
              {DAMAGE_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <div className="flex gap-1" role="group" aria-label="Damage adjustment">
              {OVERRIDES.map((o) => (
                <button
                  key={o.key}
                  type="button"
                  aria-pressed={override === o.key}
                  onClick={() => setOverride(override === o.key ? 'auto' : o.key)}
                  className={`min-h-10 rounded px-2 text-xs ${override === o.key ? 'bg-amber-600' : 'bg-zinc-800 hover:bg-zinc-700'}`}
                >
                  {o.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className={btn}
              disabled={busy || adjusted === null}
              onClick={() => adjusted && run(() => encounter.damage(c.id, adjusted.amount), () => setDmg(''))}
            >
              Apply
            </button>
          </div>
          {adjusted && dmgPreview && (
            <p className="text-xs text-zinc-400">
              {amount} {dmgType || 'damage'} {'->'} {adjusted.amount} ({APPLIED_LABEL[adjusted.applied]}); HP {c.hp.current} {'->'} {dmgPreview.current}
              {dmgPreview.temp !== c.hp.temp ? `, temp ${c.hp.temp} -> ${dmgPreview.temp}` : ''}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-14">Heal</span>
            <input className={`${input} w-20`} inputMode="numeric" aria-label="Heal amount" value={heal} onChange={(e) => setHeal(e.target.value)} />
            <button type="button" className={btn} disabled={busy || healAmount === null} onClick={() => healAmount !== null && run(() => encounter.heal(c.id, healAmount), () => setHeal(''))}>
              Apply
            </button>
            {healPreview !== null && <span className="text-xs text-zinc-400">HP {c.hp.current} {'->'} {healPreview}</span>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-14">Temp HP</span>
            <input className={`${input} w-20`} inputMode="numeric" aria-label="Temp HP value" value={temp} onChange={(e) => setTemp(e.target.value)} />
            <button
              type="button"
              className={btn}
              disabled={busy || parseAmount(temp) === null || Number(temp) > 10000}
              onClick={() => run(() => encounter.setTempHp(c.id, Number(temp)), () => setTemp(''))}
            >
              Set
            </button>
          </div>
        </div>
      ) : (
        !c.isPc && <p className="text-xs text-zinc-400">No hit points yet. Set them below.</p>
      )}
      {!c.isPc && (
        <div className="flex flex-wrap items-end gap-2">
          {(
            [
              ['HP', stats.hp, (v: string) => setHpForm({ ...hpForm, hp: v, max: stats.max, ac: acValue })],
              ['Max HP', stats.max, (v: string) => setHpForm({ ...hpForm, max: v, hp: stats.hp, ac: acValue })],
              ['AC', acValue, (v: string) => setHpForm({ hp: stats.hp, max: stats.max, ac: v })],
            ] as const
          ).map(([label, value, set]) => (
            <label key={label} className="flex flex-col text-xs text-zinc-400">
              {label}
              <input className={`${input} w-20 text-zinc-100`} inputMode="numeric" value={value} onChange={(e) => set(e.target.value)} />
            </label>
          ))}
          <button
            type="button"
            className={btn}
            disabled={busy}
            onClick={() =>
              run(
                () => encounter.setStats(c.id, { hp: Number(stats.hp), hpMax: Number(stats.max), ac: acValue.trim() === '' ? null : Number(acValue) }),
                () => setHpForm({ hp: '', max: '', ac: '' }),
              )
            }
          >
            Set
          </button>
        </div>
      )}
      <ConditionPicker
        active={c.conditions}
        exhaustion={c.exhaustion}
        onToggle={(k) => void run(() => encounter.toggleCondition(c.id, k))}
        onExhaustion={(n) => void run(() => encounter.setExhaustion(c.id, n))}
      />
      <div className="flex flex-wrap items-center gap-2">
        {c.monsterSlug && !c.unknownMonster && (
          <button type="button" className={btn} aria-expanded={statblockOpen} onClick={onToggleStatblock}>
            Statblock
          </button>
        )}
        <button
          type="button"
          className={`${btn} text-red-300`}
          disabled={busy}
          onClick={() => window.confirm(`Remove ${c.label} from combat?`) && void run(() => encounter.remove(c.id))}
        >
          Remove from combat
        </button>
        {message && <span className="text-xs text-red-400">{message}</span>}
      </div>
    </section>
  );
}
