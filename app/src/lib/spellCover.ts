// What cover means for a saving throw, and how it travels from the caster to the GM screen without a new
// column: the casting client writes one short tag in the card's reasons, the card hides it from the table
// (publicReasons) and only the GM panel reads it. Pure, no I/O. The server never sees the bonus: the GM
// decides whether to apply it (the suggestion never changes a roll by itself).
import type { CoverLevel } from '@/lib/spellLineOfSight';

type PartialCover = 'half' | 'three_quarters';

export const COVER_SAVE_BONUS: Record<PartialCover, number> = { half: 2, three_quarters: 5 };

const TAG_PREFIX = 'cover:';

export function coverLabel(level: PartialCover): string {
  return level === 'half' ? 'half cover' : 'three-quarters cover';
}

/** Cover adds to Dexterity saves only. */
export function coverSaveBonus(level: CoverLevel, ability: string | null): number {
  if (level !== 'half' && level !== 'three_quarters') return 0;
  return ability?.toLowerCase() === 'dex' ? COVER_SAVE_BONUS[level] : 0;
}

/** The tag for the reasons list of a card, or null when there is nothing to say. */
export function coverTag(level: CoverLevel | undefined): string | null {
  return level === 'half' || level === 'three_quarters' ? `${TAG_PREFIX}${level}` : null;
}

export function coverFromReasons(reasons: readonly string[]): PartialCover | null {
  for (const r of reasons) {
    if (r === `${TAG_PREFIX}half`) return 'half';
    if (r === `${TAG_PREFIX}three_quarters`) return 'three_quarters';
  }
  return null;
}

/** The reasons the whole table may read: the cover tag is for the GM panel only. */
export function publicReasons(reasons: readonly string[]): string[] {
  return reasons.filter((r) => !r.startsWith(TAG_PREFIX));
}

export type CoverHintText = { line: string; wouldSucceed: boolean };

/**
 * The GM suggestion for a Dexterity save of a covered target. Before the roll it says what to add; after it,
 * whether the bonus would have changed the outcome. Null when the card has no cover or is not a Dexterity save.
 */
export function coverHint(args: {
  cover: PartialCover | null;
  ability: string | null;
  dc: number | null;
  /** Total of the save once rolled (GM only), null before. */
  total: number | null;
  succeeded: boolean | null;
}): CoverHintText | null {
  const { cover, ability, dc, total, succeeded } = args;
  if (!cover) return null;
  const bonus = coverSaveBonus(cover, ability);
  if (bonus === 0) return null;
  const head = `GM only: the target has ${coverLabel(cover)}, +${bonus} to the Dexterity save.`;
  if (succeeded === null || total === null || dc === null) {
    return { line: `${head} Add it to the total before comparing with DC ${dc ?? '?'}.`, wouldSucceed: false };
  }
  if (succeeded) return { line: `${head} The save succeeded without it.`, wouldSucceed: false };
  if (total + bonus >= dc) {
    return { line: `${head} With it the total is ${total + bonus} against DC ${dc}: the save would succeed. Choose the half damage outcome below if you accept it.`, wouldSucceed: true };
  }
  return { line: `${head} Even with it the total is ${total + bonus} against DC ${dc}: the save still fails.`, wouldSucceed: false };
}
