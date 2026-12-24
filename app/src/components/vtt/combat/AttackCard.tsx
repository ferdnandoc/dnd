'use client';

import { publicReasons } from '@/lib/spellCover';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  amountFor,
  defaultApplyMode,
  defaultShow,
  outcomeText,
  parseDamageParts,
  shownResultText,
  statusText,
  suggestDamage,
  type ApplyMode,
} from '@/lib/attackRules';
import type { DamageOverride } from '@/lib/combat';
import { presetKeyOf, SOURCE_PRESETS, type AttackSource } from '@/lib/damageDefenses';
import { previewDamage } from '@/lib/combat';
import { GM_ROLL_TAG } from '@/lib/combatFlow';
import { conditionLine, saveHeadline, saveOutcomeText, suggestSaveOutcome } from '@/lib/spellTargeting';
import type { AttackCardRow, ResolutionRow, ResolveInput } from '@/lib/useCombatAttacks';
import { cardRollIds, useRollsHeld } from '@/lib/dice3d/rollStage';
import type { CombatantView } from '@/lib/encounterActions';
import { Button } from '@/components/ui/Button';

const APPLIED: Record<string, string> = {
  normal: 'normal',
  resisted: 'resisted',
  vulnerable: 'vulnerable',
  resisted_vulnerable: 'resisted and vulnerable',
  immune: 'immune',
};
const OVERRIDES: { key: DamageOverride; label: string }[] = [
  { key: 'auto', label: 'Auto' },
  { key: 'normal', label: 'Normal' },
  { key: 'resist', label: 'Resist' },
  { key: 'vulnerable', label: 'Vulnerable' },
  { key: 'immune', label: 'Immune' },
];
const MODE_LABEL: Record<ApplyMode, string> = { full: 'Full', half: 'Half', none: 'Nothing' };
const select = 'min-h-11 rounded-md border border-line-strong bg-ink px-2 text-bone';

function Who({
  label,
  characterId,
  campaignId,
  onShow,
}: {
  label: string;
  characterId: string | null;
  campaignId: string;
  onShow?: () => void;
}) {
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
      <strong className="font-semibold text-bone">{label}</strong>
      {characterId && (
        <Link
          href={`/campaigns/${campaignId}/characters/${characterId}`}
          className="text-aux text-teal underline decoration-dotted hover:text-teal-hover"
          aria-label={`Open the sheet of ${label}`}
        >
          Sheet
        </Link>
      )}
      {onShow && (
        <button type="button" onClick={onShow} className="text-aux text-teal underline decoration-dotted hover:text-teal-hover" aria-label={`Show ${label} on the map`}>
          On map
        </button>
      )}
    </span>
  );
}

/**
 * The card everyone reads. It is built only from the public columns of the card: no armor class,
 * hit points, resistance or multiplier ever reach it. `children` is where the GM's confirmation goes.
 */
export function AttackCardView({
  card,
  campaignId,
  isDm,
  tokenOf,
  onSelectToken,
  children,
}: {
  card: AttackCardRow;
  campaignId: string;
  isDm: boolean;
  tokenOf?: (combatantId: string | null) => string | null;
  onSelectToken?: (tokenId: string) => void;
  children?: React.ReactNode;
}) {
  const rolling = useRollsHeld(cardRollIds(card));
  const parts = parseDamageParts(card.damage);
  const shown = shownResultText({ shown_kind: card.shown_kind, shown_amount: card.shown_amount, target_label: card.target_label });
  const status = statusText({ hit: card.hit, resolved_at: card.resolved_at }, isDm);
  const isSave = card.kind === 'save';
  const isRecurring = card.kind === 'recurring' || card.recurring_effect_id !== null;
  // A dart that hits on its own: no attack roll and no save, only the damage.
  const isAuto = card.kind === 'auto';
  const condition = conditionLine(card);
  const outcomeTone = card.hit === false ? 'text-mist' : card.crit ? 'text-teal font-semibold' : 'text-teal';
  const showOn = (id: string | null) => {
    const t = tokenOf?.(id) ?? null;
    return t && onSelectToken ? () => onSelectToken(t) : undefined;
  };
  return (
    <article
      aria-label={isRecurring ? `${card.label} on ${card.target_label}` : `${card.attacker_label} ${isSave || isAuto ? 'casts at' : 'attacks'} ${card.target_label}`}
      data-testid="attack-card"
      className="space-y-1 rounded-md border border-line bg-ink p-2 text-aux"
    >
      {card.visibility === 'gm' && <p className="text-ember">{GM_ROLL_TAG}</p>}
      {isRecurring ? (
        <p className="text-bone" data-testid="recurring-line">
          <strong className="font-semibold">{card.label}</strong>
          <span className="text-mist"> recurring damage on </span>
          <Who label={card.target_label} characterId={card.target_character_id} campaignId={campaignId} onShow={showOn(card.target_combatant_id)} />
        </p>
      ) : (
        <p className="text-bone">
          <Who label={card.attacker_label} characterId={card.attacker_character_id} campaignId={campaignId} onShow={showOn(card.attacker_combatant_id)} />
          <span className="text-mist">{isSave || isAuto ? ` casts ${card.label} at ` : ' attacks '}</span>
          <Who label={card.target_label} characterId={card.target_character_id} campaignId={campaignId} onShow={showOn(card.target_combatant_id)} />
        </p>
      )}
      {rolling ? (
        <p className="text-mist">Rolling...</p>
      ) : (
        <>
          {card.kind === 'recurring' ? null : isAuto ? (
            <p className="text-teal" data-testid="auto-hit">Hits automatically</p>
          ) : isSave ? (
            <p className="num text-bone" data-testid="save-line">
              {saveHeadline(card)}: <span className="text-teal" data-testid="save-outcome">{saveOutcomeText(card, isDm)}</span>
            </p>
          ) : (
            <p className="num text-bone">
              {card.label}: <strong className="font-semibold">{card.attack_total}</strong>
              <span className="text-mist"> (d20 {card.natural_roll}</span>
              {card.mode !== 'normal' && <span className="text-mist">, {card.mode}</span>}
              <span className="text-mist">)</span>
              {' '}
              <span className={outcomeTone} data-testid="attack-outcome">
                {outcomeText({ hit: card.hit, crit: card.crit, natural_roll: card.natural_roll ?? 0 })}
              </span>
            </p>
          )}
          {condition && <p className="text-mist" data-testid="spell-condition">{condition}</p>}
          {publicReasons(card.reasons).length > 0 && (
            <ul className="text-mist">
              {publicReasons(card.reasons).map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
          {parts.length > 0 && (
            <p className="num text-mist" data-testid="attack-damage-rolled">
              Damage rolled: {parts.map((p) => `${p.total}${p.type ? ` ${p.type}` : ''}`).join(' + ')}
            </p>
          )}
          {shown && (
            <p className="text-bone" data-testid="attack-shown">
              {shown}
            </p>
          )}
          {status && <p className="text-mist">{status}</p>}
          {children}
        </>
      )}
    </article>
  );
}

/** The GM's confirmation. Lives only in the GM's UI; none of this is in the public card or its realtime. */
export function ResolvePanel({
  card,
  target,
  resolution,
  onResolve,
  onShow,
  onPublish,
  sourceHint,
}: {
  card: AttackCardRow;
  sourceHint?: AttackSource;
  target: CombatantView | undefined;
  resolution: ResolutionRow | undefined;
  onResolve: (input: ResolveInput) => Promise<{ error: string | null }>;
  onShow: (kind: 'none' | 'hit' | 'damage', amount: number | null) => Promise<{ error: string | null }>;
  /** Makes a GM card and its dice rolls public. */
  onPublish?: () => Promise<{ error: string | null }>;
}) {
  const [makePublic, setMakePublic] = useState(false);
  const parts = useMemo(() => parseDamageParts(card.damage), [card.damage]);
  const [overrides, setOverrides] = useState<(DamageOverride | undefined)[]>([]);
  const [mode, setMode] = useState<ApplyMode>(card.kind === 'save' ? suggestSaveOutcome(card.save_success, card.half_on_save) : defaultApplyMode(card.hit));
  const [show, setShow] = useState<'none' | 'hit' | 'damage'>(defaultShow(card.target_character_id !== null, card.hit));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A spell is magical; a weapon from a sheet brings its own flags; anything else the GM picks.
  const [sourceKey, setSourceKey] = useState<string>(presetKeyOf(sourceHint ?? (card.kind === 'save' ? { magical: true } : undefined)));
  const source = SOURCE_PRESETS.find((p) => p.key === sourceKey)?.source;
  const suggestion = useMemo(
    () => suggestDamage(parts, target?.defenses ?? null, overrides, source),
    [parts, target?.defenses, overrides, source],
  );
  const notes = [...new Set(suggestion.parts.flatMap((p) => p.notes))];
  const amount = amountFor(mode, suggestion.sum);
  const hp = target?.hp ?? null;
  const preview = hp ? previewDamage({ current: hp.current, temp: hp.temp }, amount) : null;

  async function run(fn: () => Promise<{ error: string | null }>) {
    setBusy(true);
    setError(null);
    const r = await fn();
    setBusy(false);
    setError(r.error);
  }

  if (resolution || card.resolved_at) {
    const applied = resolution?.amount_applied;
    const bd = Array.isArray(resolution?.breakdown) ? (resolution?.breakdown as { type?: string; raw?: number; applied?: string; amount?: number }[]) : [];
    return (
      <div className="space-y-1 border-t border-line pt-1 text-ember" data-testid="resolution-summary">
        <p className="num">
          GM only: applied {applied ?? 0}{resolution ? ` (${MODE_LABEL[resolution.mode as ApplyMode] ?? resolution.mode})` : ''}
          {resolution?.hp_after != null ? `; HP now ${resolution.hp_after}/${resolution.hp_max}` : ''}
        </p>
        {bd.length > 0 && (
          <ul className="num text-mist">
            {bd.map((p, i) => (
              <li key={i}>
                {p.raw} {p.type} {'->'} {p.amount} ({APPLIED[p.applied ?? 'normal'] ?? p.applied})
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-2 text-bone">
          <span className="text-mist">Table sees:</span>
          {(
            [
              ['none', 'Nothing'],
              ['hit', 'The attack lands'],
              ...(card.target_character_id !== null ? ([['damage', `${card.target_label} takes ${applied ?? 0}`]] as const) : []),
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              disabled={busy}
              aria-pressed={(card.shown_kind ?? 'none') === k}
              onClick={() => void run(() => onShow(k, k === 'damage' ? applied ?? 0 : null))}
              className={`min-h-11 rounded-md border px-3 ${(card.shown_kind ?? 'none') === k ? 'border-teal bg-teal font-semibold text-ink' : 'border-line-strong bg-slate hover:bg-slate-hover'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {card.visibility === 'gm' && onPublish && (
          <div>
            <Button variant="secondary" disabled={busy} onClick={() => void run(onPublish)}>
              Make roll public
            </Button>
            <p className="text-mist">Reveals the names on the card to the table.</p>
          </div>
        )}
        {error && (
          <p role="alert" className="text-danger-soft">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2 border-t border-ember/40 pt-2" aria-label="GM confirmation" data-testid="resolve-panel">
      <p className="text-ember">Only you see this panel. The table sees the result of the roll and nothing else until you choose.</p>
      {parts.length > 0 && (
        <label className="flex flex-wrap items-center gap-2 text-bone">
          <span>Attack source</span>
          <select aria-label="Attack source" className={select} value={sourceKey} onChange={(e) => setSourceKey(e.target.value)}>
            {SOURCE_PRESETS.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {notes.length > 0 && (
        <ul className="text-ember" data-testid="defense-notes">
          {notes.map((n) => (
            <li key={n}>{n}. Pick the attack source, or adjust the part by hand.</li>
          ))}
        </ul>
      )}
      {parts.length === 0 ? (
        <p className="text-mist">No damage was rolled.</p>
      ) : (
        <ul className="space-y-1">
          {parts.map((p, i) => {
            const r = suggestion.parts[i];
            return (
              <li key={i} className="flex flex-wrap items-center gap-2">
                <span className="num text-bone">
                  {p.total} {p.type || 'damage'} {'->'} {r.amount} ({APPLIED[r.applied]})
                </span>
                <select
                  aria-label={`Adjustment for ${p.type || 'damage'} part ${i + 1}`}
                  className={select}
                  value={overrides[i] ?? 'auto'}
                  onChange={(e) =>
                    setOverrides((prev) => {
                      const next = [...prev];
                      next[i] = e.target.value as DamageOverride;
                      return next;
                    })
                  }
                >
                  {OVERRIDES.map((o) => (
                    <option key={o.key} value={o.key}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-1" role="group" aria-label="How much to apply">
        {(['full', 'half', 'none'] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
            className={`min-h-11 rounded-md border px-3 ${mode === m ? 'border-teal bg-teal font-semibold text-ink' : 'border-line-strong bg-slate hover:bg-slate-hover'}`}
          >
            {MODE_LABEL[m]}
          </button>
        ))}
      </div>
      <p className="num text-bone">
        Apply {amount}
        {preview && hp ? `: HP ${hp.current} -> ${preview.current}${preview.temp !== hp.temp ? `, temp ${hp.temp} -> ${preview.temp}` : ''}` : ''}
      </p>
      <label className="flex flex-wrap items-center gap-2 text-bone">
        <span>Show result to table</span>
        <select aria-label="Show result to table" className={select} value={show} onChange={(e) => setShow(e.target.value as typeof show)}>
          <option value="none">Nothing</option>
          <option value="hit">{card.kind === 'save' ? 'The spell takes effect' : 'The attack lands'}</option>
          {card.target_character_id !== null && <option value="damage">{card.target_label} takes {amount} damage</option>}
        </select>
      </label>
      {card.visibility === 'gm' && onPublish && (
        <div>
          <label className="flex items-center gap-2 text-bone">
            <input type="checkbox" checked={makePublic} onChange={(e) => setMakePublic(e.target.checked)} className="h-5 w-5" />
            <span>Make this roll public</span>
          </label>
          <p className="text-mist">Reveals the names on the card to the table.</p>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant={amount > 0 ? 'danger' : 'secondary'}
          disabled={busy || (!target && amount > 0)}
          onClick={() =>
            void run(async () => {
              const r = await onResolve({
                mode,
                amount,
                breakdown: suggestion.parts.map((p) => ({ type: p.type, raw: p.raw, applied: p.applied, amount: p.amount })),
                show,
              });
              if (r.error || !makePublic || !onPublish) return r;
              return onPublish();
            })
          }
        >
          {amount > 0 ? `Apply ${amount} damage` : 'Apply nothing'}
        </Button>
      </div>
      {!target && <p className="text-mist">The target left the fight, so only Nothing can be applied.</p>}
      {error && (
        <p role="alert" className="text-danger-soft">
          {error}
        </p>
      )}
    </div>
  );
}
