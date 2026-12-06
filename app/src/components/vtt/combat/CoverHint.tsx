'use client';

import { coverFromReasons, coverHint } from '@/lib/spellCover';
import type { AttackCardRow, SaveRollRow } from '@/lib/useCombatAttacks';

/** GM only: the cover suggestion for a Dexterity save. Never applied by itself; the GM reads it and decides. */
export function CoverHint({ card, saveRoll }: { card: AttackCardRow; saveRoll: SaveRollRow | undefined }) {
  const hint = coverHint({
    cover: coverFromReasons(card.reasons),
    ability: card.save_ability,
    dc: card.save_dc,
    total: saveRoll && !saveRoll.auto_fail ? saveRoll.total : null,
    succeeded: card.save_success,
  });
  if (!hint) return null;
  return (
    <p className="text-ember" data-testid="cover-hint">
      {hint.line}
    </p>
  );
}
