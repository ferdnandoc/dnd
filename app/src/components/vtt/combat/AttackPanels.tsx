'use client';

import { useEffect, useMemo, useState } from 'react';
import { sheetMismatches } from '@/lib/sheetCheck';
import { computeSheet, type SheetInput } from '@/lib/sheet';
import { loadCharacterCombat, type AttackOption, type CharacterCombat } from '@/lib/characterCombat';
import { damageWithExtras, extraLabel, extrasReason } from '@/lib/extraDamage';
import { createClient } from '@/lib/supabase/client';
import type { AttackSource } from '@/lib/damageDefenses';
import type { CombatantView } from '@/lib/encounterActions';
import type { useEncounter } from '@/lib/useEncounter';
import type { AttackCardRow } from '@/lib/useCombatAttacks';
import { Button } from '@/components/ui/Button';
import { AttackCardView, ResolvePanel } from './AttackCard';
import { CoverHint } from './CoverHint';
import { ConcentrationCheck } from './ConcentrationCheck';
import { ApplyConditionButton, pcSaveBonus, SaveRollPanel, SpellCastSection } from './SpellCards';
import { AttackButton, ModePicker, TargetPicker, useAttackTargeting } from './AttackTargeting';

// An area spell makes one card per target, so the feed holds more than a single attack needs.
const FEED_LIMIT = 12;
const rollBtn =
  'inline-flex min-h-11 items-center rounded-md border border-line-strong bg-slate px-3 py-1 text-left text-aux hover:bg-slate-hover disabled:opacity-50';

/** After the GM applied damage to a target that concentrates: the Constitution save. */
function CardConcentration({ encounter, card }: { encounter: ReturnType<typeof useEncounter>; card: AttackCardRow }) {
  const resolution = encounter.attacks.resolutions[card.id];
  const target = encounter.combatants.find((c) => c.id === card.target_combatant_id);
  if (!resolution || !target) return null;
  return <ConcentrationCheck encounter={encounter} target={target} damage={resolution.amount_applied} hpAfter={resolution.hp_after} />;
}

/** GM only: the flags of the weapon behind each player attack, read from the attacker's sheet (never stored on the card). */
export function useWeaponSources(encounter: ReturnType<typeof useEncounter>, isDm: boolean, cards: AttackCardRow[]): Record<string, AttackSource | undefined> {
  const supabase = useMemo(() => createClient(), []);
  const [byCharacter, setByCharacter] = useState<Record<string, AttackOption[]>>({});
  const wanted = isDm ? [...new Set(cards.flatMap((c) => (c.kind !== 'save' && c.attacker_character_id ? [c.attacker_character_id] : [])))] : [];
  const missing = wanted.filter((id) => !byCharacter[id] && encounter.characters[id]);
  const key = missing.join(',');
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    for (const id of key.split(',')) {
      const ch = encounter.characters[id];
      if (!ch) continue;
      loadCharacterCombat(supabase, ch)
        .then((r) => !cancelled && setByCharacter((prev) => ({ ...prev, [id]: r.attacks })))
        .catch(() => !cancelled && setByCharacter((prev) => ({ ...prev, [id]: [] })));
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, key]);
  const out: Record<string, AttackSource | undefined> = {};
  for (const c of cards) {
    if (!c.attacker_character_id) continue;
    out[c.id] = byCharacter[c.attacker_character_id]?.find((a) => a.name === c.label)?.source;
  }
  return out;
}

/** GM only: what on a player's card differs from their sheet. */
function SheetCheck({ encounter, card }: { encounter: ReturnType<typeof useEncounter>; card: AttackCardRow }) {
  const supabase = useMemo(() => createClient(), []);
  const [combat, setCombat] = useState<CharacterCombat | null>(null);
  const character = card.attacker_character_id ? encounter.characters[card.attacker_character_id] : undefined;
  const characterId = character?.id;
  useEffect(() => {
    if (!character) return;
    let cancelled = false;
    loadCharacterCombat(supabase, character)
      .then((r) => !cancelled && setCombat(r))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, characterId]);
  if (!character || !combat) return null;
  const spellcasting = computeSheet(character as unknown as SheetInput).spellcasting;
  const lines = sheetMismatches(card, {
    attacks: combat.attacks,
    critMin: combat.critMin,
    spellAttack: spellcasting?.attack.total ?? null,
    spellSaveDc: spellcasting?.saveDc.total ?? null,
    exhaustion: encounter.combatants.find((c) => c.id === card.attacker_combatant_id)?.exhaustion ?? 0,
  });
  if (lines.length === 0) return null;
  return (
    <ul className="text-ember" data-testid="sheet-mismatch" aria-label="Differs from the sheet">
      {lines.map((l) => (
        <li key={l}>Check the sheet: {l}</li>
      ))}
    </ul>
  );
}

/** The GM's controls under an attack card (save roll, cover, confirmation, condition). Shared by the Combat section and the Table log. */
export function AttackCardGmControls({
  encounter,
  card,
  source,
}: {
  encounter: ReturnType<typeof useEncounter>;
  card: AttackCardRow;
  source: AttackSource | undefined;
}) {
  const target = encounter.combatants.find((c) => c.id === card.target_combatant_id);
  const ready = card.hit !== false && (card.kind !== 'save' || card.save_success !== null);
  return (
    <>
      <SheetCheck encounter={encounter} card={card} />
      {card.kind === 'save' && (
        <SaveRollPanel
          card={card}
          target={target}
          saveRoll={encounter.attacks.saveRolls[card.id]}
          pcBonus={pcSaveBonus(encounter, card)}
          onRoll={(bonus, mode) => encounter.attacks.rollSave(card.id, bonus, mode)}
        />
      )}
      {card.kind === 'save' && <CoverHint card={card} saveRoll={encounter.attacks.saveRolls[card.id]} />}
      {ready && (
        <ResolvePanel
          card={card}
          sourceHint={source}
          target={target}
          resolution={encounter.attacks.resolutions[card.id]}
          onResolve={(input) => encounter.attacks.resolve(card.id, input)}
          onShow={(kind, amount) => encounter.attacks.showResult(card.id, kind, amount)}
          onPublish={() => encounter.attacks.publish(card.id)}
        />
      )}
      {ready && <ApplyConditionButton card={card} onApply={() => encounter.attacks.applyCondition(card.id)} />}
      {card.save_success === true && card.recurring_effect_id && encounter.recurring.effects.some((e) => e.id === card.recurring_effect_id && e.save_ends) && (
        <Button variant="secondary" onClick={() => void encounter.recurring.end(card.recurring_effect_id!)}>
          Save succeeded: end {card.label}
        </Button>
      )}
      <CardConcentration encounter={encounter} card={card} />
    </>
  );
}

/** The latest attacks of this fight. Everyone reads the public card; only the GM gets the confirmation. */
export function AttackFeed({
  encounter,
  isDm,
  campaignId,
  onSelectToken,
}: {
  encounter: ReturnType<typeof useEncounter>;
  isDm: boolean;
  campaignId: string;
  onSelectToken: (tokenId: string) => void;
}) {
  const cards = encounter.attacks.cards.slice(0, FEED_LIMIT);
  const sources = useWeaponSources(encounter, isDm, cards);
  if (cards.length === 0) return null;
  const tokenOf = (id: string | null) => encounter.combatants.find((c) => c.id === id)?.tokenId ?? null;
  return (
    <div className="space-y-2" aria-label="Attacks">
      <h3 className="text-body font-semibold">Attacks</h3>
      <ul className="space-y-2">
        {cards.map((card) => (
          <li key={card.id}>
            <AttackCardView card={card} campaignId={campaignId} isDm={isDm} tokenOf={tokenOf} onSelectToken={onSelectToken}>
              {isDm && <AttackCardGmControls encounter={encounter} card={card} source={sources[card.id]} />}
            </AttackCardView>
          </li>
        ))}
      </ul>
    </div>
  );
}

function OwnAttacker({ encounter, c }: { encounter: ReturnType<typeof useEncounter>; c: CombatantView }) {
  const supabase = useMemo(() => createClient(), []);
  const targeting = useAttackTargeting({ encounter, attacker: c, isDm: false });
  const [combat, setCombat] = useState<CharacterCombat | null>(null);
  const attacks: AttackOption[] | null = combat?.attacks ?? null;
  const extras = combat?.extras ?? [];
  // The player picks which extra damages (Sneak Attack, Smite, Hex) go with the next attack.
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [failed, setFailed] = useState(false);
  const character = c.characterId ? encounter.characters[c.characterId] : undefined;
  const characterId = character?.id;

  useEffect(() => {
    if (!character) return;
    let cancelled = false;
    loadCharacterCombat(supabase, character)
      .then((r) => !cancelled && setCombat(r))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
    // The sheet changes while playing (hit points), the attacks do not: reload only for another sheet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase, characterId]);

  return (
    <section className="space-y-2 rounded-md border border-line p-2" aria-label={`Attack with ${c.label}`}>
      <h3 className="text-body font-semibold">Attack with {c.label}</h3>
      {targeting.options.length === 0 ? (
        <p className="text-mist">No target in sight.</p>
      ) : (
        <>
          <TargetPicker targeting={targeting} id={`target-${c.id}`} allowNone={false} />
          {targeting.target && <ModePicker targeting={targeting} />}
        </>
      )}
      <SpellCastSection encounter={encounter} c={c} targeting={targeting} />
      {failed && (
        <p role="alert" className="text-danger-soft">
          Could not load your attacks. Reload the page.
        </p>
      )}
      {attacks && attacks.length === 0 && <p className="text-mist">No attacks on your sheet yet. Add them in Edit, or equip a weapon.</p>}
      {attacks && attacks.length > 0 && extras.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Extra damage">
          <span className="text-aux text-mist">Add to the next attack:</span>
          {extras.map((e) => (
            <button
              key={e.key}
              type="button"
              aria-pressed={picked.has(e.key)}
              onClick={() =>
                setPicked((prev) => {
                  const next = new Set(prev);
                  if (next.has(e.key)) next.delete(e.key);
                  else next.add(e.key);
                  return next;
                })
              }
              className={`min-h-11 rounded-md border px-3 text-aux ${picked.has(e.key) ? 'border-teal bg-teal font-semibold text-ink' : 'border-line-strong bg-slate hover:bg-slate-hover'}`}
            >
              {extraLabel(e)}
            </button>
          ))}
        </div>
      )}
      {attacks && attacks.length > 0 && (
        <ul className="space-y-1.5">
          {attacks.map((a) => (
            <li key={a.key} className="flex flex-wrap items-center gap-2">
              <span className="w-28 text-aux text-bone">{a.name}</span>
              <AttackButton
                targeting={targeting}
                className={rollBtn}
                onLaunched={() => setPicked(new Set())}
                spec={{
                  name: a.name,
                  toHit: a.toHit,
                  range: a.range,
                  damage: damageWithExtras(
                    a.damageDice ? [{ type: a.damageType.toLowerCase(), dice: a.damageDice, bonus: a.damageBonus }] : [],
                    extras,
                    picked,
                  ),
                  critMin: combat?.critMin,
                  extraReasons: [extrasReason(extras, picked)].flatMap((r) => (r ? [r] : [])),
                }}
              />
              <span className="num text-mist">
                {a.damageDice ? `${a.damageDice}${a.damageBonus ? (a.damageBonus > 0 ? `+${a.damageBonus}` : a.damageBonus) : ''} ${a.damageType}` : 'no damage'}
              </span>
            </li>
          ))}
        </ul>
      )}
      {targeting.error && (
        <p role="alert" className="text-danger-soft">
          {targeting.error}
        </p>
      )}
    </section>
  );
}

/** Players attack with their own characters in the fight. The server decides hit or miss. */
export function PlayerAttackPanel({ encounter }: { encounter: ReturnType<typeof useEncounter> }) {
  const own = encounter.combatants.filter((c) => c.isOwn && c.characterId);
  if (own.length === 0 || !encounter.encounter || encounter.encounter.round < 1) return null;
  return (
    <div className="space-y-2">
      {own.map((c) => (
        <OwnAttacker key={c.id} encounter={encounter} c={c} />
      ))}
    </div>
  );
}
