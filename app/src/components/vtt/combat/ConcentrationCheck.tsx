'use client';

import { useState } from 'react';
import { concentrationAfterDamage, concentrationHeld, monsterConSaveBonus } from '@/lib/concentration';
import { formatModifier } from '@/lib/dnd';
import type { CombatantView } from '@/lib/encounterActions';
import type { useEncounter } from '@/lib/useEncounter';
import { Button } from '@/components/ui/Button';

type Encounter = ReturnType<typeof useEncounter>;

/**
 * GM only. Shown after a combatant that concentrates took damage: 0 HP ends it, otherwise a
 * Constitution save at DC 10 or half the damage, whichever is higher. A monster rolls here (the
 * server does not hold the number); a player character rolls on the sheet. A failed save is only
 * offered as "End concentration": the GM decides what the lost spell does.
 */
export function ConcentrationCheck({
  encounter,
  target,
  damage,
  hpAfter,
}: {
  encounter: Encounter;
  target: CombatantView;
  damage: number;
  hpAfter: number | null;
}) {
  const [roll, setRoll] = useState<{ d20: number; total: number; held: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!target.concentratingOn || damage <= 0) return null;
  const outcome = concentrationAfterDamage(hpAfter ?? 1, damage);
  const monster = target.monsterSlug ? encounter.monsters[target.monsterSlug] : null;
  const bonus = monsterConSaveBonus(monster?.saving_throws, monster?.con_score ?? null);

  async function end() {
    setBusy(true);
    setError(null);
    const r = target.characterId ? { error: 'End it on the character sheet.' } : await encounter.setConcentration(target.id, null);
    setBusy(false);
    setError(r.error);
  }

  const endButton = !target.characterId && (
    <Button variant="danger" disabled={busy} onClick={() => void end()}>
      End concentration on {target.concentratingOn}
    </Button>
  );

  return (
    <div className="space-y-1 border-t border-ember/40 pt-2" data-testid="concentration-check">
      <p className="text-ember">
        GM only: {target.label} is concentrating on {target.concentratingOn}.
      </p>
      {outcome.ends ? (
        <>
          <p className="text-bone">Down at 0 HP: concentration ends with no save.</p>
          {endButton}
        </>
      ) : target.characterId ? (
        <p className="text-bone">Constitution save DC {outcome.dc}. The player rolls it on the sheet.</p>
      ) : (
        <>
          <p className="num text-bone">
            Constitution save DC {outcome.dc} (bonus {formatModifier(bonus)})
          </p>
          {!roll && (
            <Button
              variant="secondary"
              onClick={() => {
                const d20 = 1 + Math.floor(Math.random() * 20);
                setRoll({ d20, total: d20 + bonus, held: concentrationHeld(d20, bonus, outcome.dc ?? 10) });
              }}
            >
              Roll {target.label} Constitution save
            </Button>
          )}
          {roll && (
            <p className="num text-bone" data-testid="concentration-roll">
              Rolled {roll.d20} {formatModifier(bonus)} = {roll.total}: {roll.held ? 'concentration holds' : 'concentration is lost'}
            </p>
          )}
          {roll && !roll.held && endButton}
        </>
      )}
      {error && (
        <p role="alert" className="text-danger-soft">
          {error}
        </p>
      )}
    </div>
  );
}
