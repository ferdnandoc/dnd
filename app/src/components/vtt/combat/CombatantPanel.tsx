'use client';

import { useEffect, useRef, useState } from 'react';
import { adjustDamage, previewDamage, previewHealing, HEALTH_BAND_LABEL, type DamageOverride } from '@/lib/combat';
import { COMBAT_WORDS } from '@/lib/combatFlow';
import type { CompendiumMonsterRow } from '@/lib/compendium';
import type { CombatantView, useEncounter } from '@/lib/useEncounter';
import { Button } from '@/components/ui/Button';
import { useAttackTargeting } from './AttackTargeting';
import { ConcentrationCheck } from './ConcentrationCheck';
import { ConditionPicker } from './ConditionPicker';
import { MonsterSpellCast } from './MonsterSpellCast';
import { MonsterStatblock } from './MonsterStatblock';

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

const input = 'num h-11 rounded-md border border-line-strong bg-ink px-2 text-bone';
const section = 'space-y-2 border-t border-line pt-3';

function parseAmount(text: string): number | null {
  const n = Number(text);
  return text.trim() !== '' && Number.isInteger(n) && n >= 0 && n <= 100000 ? n : null;
}

export function CombatantPanel({
  encounter,
  combatant: c,
  monster,
  campaignId,
}: {
  encounter: ReturnType<typeof useEncounter>;
  combatant: CombatantView;
  /** The compendium entry of a monster; null for characters and tokens without one. */
  monster: CompendiumMonsterRow | null;
  campaignId: string;
}) {
  const [dmg, setDmg] = useState('');
  const [dmgType, setDmgType] = useState('');
  const [override, setOverride] = useState<DamageOverride>('auto');
  const [heal, setHeal] = useState('');
  const [temp, setTemp] = useState('');
  const [hpForm, setHpForm] = useState({ hp: '', max: '', ac: '' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [statblockOpen, setStatblockOpen] = useState(true);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [lastHit, setLastHit] = useState<{ damage: number; hpAfter: number | null } | null>(null);
  const [spell, setSpell] = useState('');
  const rootRef = useRef<HTMLElement>(null);
  const targeting = useAttackTargeting({ encounter, attacker: c, isDm: true });
  // The panel mounts when a combatant is selected: bring it (and its statblock) into view.
  useEffect(() => {
    rootRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, []);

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
  const hpTone = !c.isPc ? 'text-ember' : 'text-bone';
  const down = c.healthBand === 'down';
  const hasStatblock = !!monster && !c.unknownMonster;

  return (
    <section ref={rootRef} className="min-w-0 space-y-3 panel p-3 text-aux" aria-label={`Combatant ${c.label}`}>
      {/* Summary and quick damage */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h3 className="text-section">{c.label}</h3>
          <p className="num text-body">
            {c.hp ? (
              <span className={hpTone}>
                HP {c.hp.current}/{c.hp.max}
                {c.hp.temp > 0 ? ` +${c.hp.temp}` : ''}
              </span>
            ) : (
              <span className="text-mist">HP -</span>
            )}
            <span className="ml-3">AC {c.ac ?? '-'}</span>
          </p>
        </div>
        {c.healthBand && (
          <p className={down ? 'text-danger-soft' : 'text-mist'}>
            {HEALTH_BAND_LABEL[c.healthBand]}
            {!c.isPc && ' (players see this, not the numbers)'}
          </p>
        )}
        {c.hp ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <label className="w-14" htmlFor={`dmg-${c.id}`}>
                Damage
              </label>
              <input id={`dmg-${c.id}`} className={`${input} w-20`} inputMode="numeric" aria-label="Damage amount" value={dmg} onChange={(e) => setDmg(e.target.value)} />
              <Button
                variant="danger"
                disabled={busy || adjusted === null}
                onClick={() =>
                  adjusted &&
                  run(
                    () => encounter.damage(c.id, adjusted.amount),
                    () => {
                      setLastHit({ damage: adjusted.amount, hpAfter: dmgPreview?.current ?? null });
                      setDmg('');
                    },
                  )
                }
              >
                Apply damage
              </Button>
            </div>
            {lastHit && <ConcentrationCheck key={`${lastHit.damage}-${lastHit.hpAfter}`} encounter={encounter} target={c} damage={lastHit.damage} hpAfter={lastHit.hpAfter} />}
            {adjusted && dmgPreview && (
              <p className="num text-mist">
                {amount} {dmgType || 'damage'} {'->'} {adjusted.amount} ({APPLIED_LABEL[adjusted.applied]}); HP {c.hp.current} {'->'} {dmgPreview.current}
                {dmgPreview.temp !== c.hp.temp ? `, temp ${c.hp.temp} -> ${dmgPreview.temp}` : ''}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <label className="w-14" htmlFor={`heal-${c.id}`}>
                Heal
              </label>
              <input id={`heal-${c.id}`} className={`${input} w-20`} inputMode="numeric" aria-label="Heal amount" value={heal} onChange={(e) => setHeal(e.target.value)} />
              <Button
                variant="primary"
                disabled={busy || healAmount === null}
                onClick={() => healAmount !== null && run(() => encounter.heal(c.id, healAmount), () => setHeal(''))}
              >
                Apply healing
              </Button>
              {healPreview !== null && (
                <span className="num text-mist">
                  HP {c.hp.current} {'->'} {healPreview}
                </span>
              )}
            </div>
          </div>
        ) : (
          !c.isPc && <p className="text-mist">No hit points yet. Set them under More HP options.</p>
        )}

        <details className="rounded-md border border-line">
          <summary className="flex min-h-11 cursor-pointer items-center px-3 font-semibold hover:bg-slate-hover">More HP options</summary>
          <div className="space-y-3 p-3">
            {c.hp && (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <label htmlFor={`dtype-${c.id}`}>Damage type</label>
                  <select id={`dtype-${c.id}`} className={input} value={dmgType} onChange={(e) => setDmgType(e.target.value)}>
                    <option value="">none</option>
                    {DAMAGE_TYPES.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Damage adjustment">
                  <span className="mr-1">Resistance</span>
                  {OVERRIDES.map((o) => (
                    <button
                      key={o.key}
                      type="button"
                      aria-pressed={override === o.key}
                      onClick={() => setOverride(override === o.key ? 'auto' : o.key)}
                      className={`min-h-11 rounded-md border px-3 ${
                        override === o.key ? 'border-teal bg-teal font-semibold text-ink' : 'border-line-strong bg-slate hover:bg-slate-hover'
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label htmlFor={`temp-${c.id}`} className="w-14">
                    Temp HP
                  </label>
                  <input id={`temp-${c.id}`} className={`${input} w-20`} inputMode="numeric" aria-label="Temp HP value" value={temp} onChange={(e) => setTemp(e.target.value)} />
                  <Button
                    variant="secondary"
                    disabled={busy || parseAmount(temp) === null || Number(temp) > 10000}
                    onClick={() => run(() => encounter.setTempHp(c.id, Number(temp)), () => setTemp(''))}
                  >
                    Set temp HP
                  </Button>
                </div>
              </>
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
                  <label key={label} className="flex flex-col text-mist">
                    {label}
                    <input className={`${input} w-20 text-bone`} inputMode="numeric" value={value} onChange={(e) => set(e.target.value)} />
                  </label>
                ))}
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() =>
                    run(
                      () => encounter.setStats(c.id, { hp: Number(stats.hp), hpMax: Number(stats.max), ac: acValue.trim() === '' ? null : Number(acValue) }),
                      () => setHpForm({ hp: '', max: '', ac: '' }),
                    )
                  }
                >
                  Set HP and AC
                </Button>
              </div>
            )}
          </div>
        </details>
      </div>

      {/* Statblock, in the panel, with rollable actions */}
      {hasStatblock && (
        <div className={section}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-body font-semibold">Statblock</h3>
            <button
              type="button"
              aria-expanded={statblockOpen}
              aria-controls={`statblock-${c.id}`}
              onClick={() => setStatblockOpen((o) => !o)}
              className="min-h-11 rounded-md border border-line-strong px-3 hover:bg-slate-hover"
            >
              {statblockOpen ? 'Hide statblock' : 'Show statblock'}
            </button>
          </div>
          {statblockOpen && (
            <div id={`statblock-${c.id}`}>
              <MonsterStatblock embedded monster={monster} tokenLabel={c.label} campaignId={campaignId} targeting={targeting} heal={{ self: c, options: encounter.combatants, encounter }} onClose={() => setStatblockOpen(false)} />
            </div>
          )}
        </div>
      )}

      {!c.characterId && !c.isPc && (
        <div className={section}>
          <MonsterSpellCast encounter={encounter} caster={c} monster={monster} targeting={targeting} />
        </div>
      )}

      <div className={section}>
        <h3 className="text-body font-semibold">Conditions</h3>
        <ConditionPicker
          active={c.conditions}
          exhaustion={c.exhaustion}
          onToggle={(k) => void run(() => encounter.toggleCondition(c.id, k))}
          onExhaustion={(n) => void run(() => encounter.setExhaustion(c.id, n))}
        />
      </div>

      {!c.characterId && (
        <div className={section}>
          <h3 className="text-body font-semibold">Concentration</h3>
          {c.concentratingOn ? (
            <div className="flex flex-wrap items-center gap-2">
              <span data-testid="monster-concentrating-on">Concentrating on {c.concentratingOn}</span>
              <Button variant="secondary" disabled={busy} onClick={() => void run(() => encounter.setConcentration(c.id, null))}>
                End concentration
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <input
                aria-label="Spell concentrated on"
                className={`${input} w-48`}
                maxLength={80}
                placeholder="Spell name"
                value={spell}
                onChange={(e) => setSpell(e.target.value)}
              />
              <Button variant="secondary" disabled={busy || spell.trim() === ''} onClick={() => void run(() => encounter.setConcentration(c.id, spell), () => setSpell(''))}>
                Start concentrating
              </Button>
            </div>
          )}
          <p className="text-mist">When it takes damage while concentrating, you get the Constitution save here and on the attack card.</p>
        </div>
      )}

      <div className={section}>
        {confirmRemove ? (
          <div role="alertdialog" aria-label={`Confirm remove ${c.label}`} className="space-y-2 rounded-md border border-danger/60 p-2">
            <p>
              Remove {c.label} from combat? Its token stays on the map.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="danger"
                disabled={busy}
                onClick={() => {
                  setConfirmRemove(false);
                  void run(() => encounter.remove(c.id));
                }}
              >
                {COMBAT_WORDS.remove}
              </Button>
              <Button variant="secondary" onClick={() => setConfirmRemove(false)}>
                Keep in combat
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="secondary" disabled={busy} onClick={() => setConfirmRemove(true)} className="text-danger-soft">
            {COMBAT_WORDS.remove}
          </Button>
        )}
        {message && (
          <p role="alert" className="text-danger-soft">
            {message}
          </p>
        )}
      </div>
    </section>
  );
}
