// Pure helpers for the species, background and class card pickers. No React, no Supabase.

import { ABILITIES, SKILLS } from '@/lib/dnd';
import type { PickOption } from '@/lib/characterOptions';
import type { BackgroundRef, ClassRef, SpeciesRef, SubclassRef } from './build';

/** Longest text a card shows before "Learn more". */
export const CARD_SUMMARY_MAX = 140;
/** Longest text kept per option for the "Learn more" expander. */
export const CARD_DETAIL_MAX = 700;

/** Markdown reduced to plain running text (headings, emphasis, list marks and links dropped). */
export function plainText(md: string): string {
  return md
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/[*_`>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Cuts text to at most `max` characters on a word boundary, adding "..." when it was cut.
 * Text that already fits is returned as is (trimmed).
 */
export function trimSummary(text: string, max = CARD_SUMMARY_MAX): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const room = max - 3;
  const cut = t.slice(0, room + 1);
  const space = cut.lastIndexOf(' ');
  const head = (space > room / 2 ? cut.slice(0, space) : t.slice(0, room)).replace(/[\s,;:.!?-]+$/, '');
  return `${head}...`;
}

/** The text kept for an entry: its summary, else the start of its description, as plain text. */
export function cardSummary(summary: string | null | undefined, descriptionMd: string | null | undefined): string {
  const s = plainText(summary ?? '');
  if (s) return trimSummary(s, CARD_DETAIL_MAX);
  return trimSummary(plainText(descriptionMd ?? ''), CARD_DETAIL_MAX);
}

export type CardFact = { label: string; value: string };

export type PickCard = {
  /** The text stored as the pick (the entry name). */
  value: string;
  /** Book or edition badge, when the list mixes them. */
  badge?: string;
  /** At most about 140 characters. */
  short: string;
  /** The longer text for "Learn more"; absent when it adds nothing over `short`. */
  more?: string;
  facts: CardFact[];
};

const abilityLabel = (k: string) => ABILITIES.find((a) => a.key === k)?.label ?? k;
const skillLabel = (k: string) => SKILLS.find((s) => s.key === k)?.label ?? k;
const featLabel = (slug: string) => slug.replace(/^(srd|bk)_/, '').replace(/-/g, ' ');

export function classFacts(ref: ClassRef): CardFact[] {
  const facts: CardFact[] = [];
  if (ref.primary_abilities?.length) facts.push({ label: 'Primary ability', value: ref.primary_abilities.map(abilityLabel).join(', ') });
  facts.push({ label: 'Hit die', value: `d${ref.hit_die}` });
  return facts;
}

export function backgroundFacts(ref: BackgroundRef): CardFact[] {
  return [
    { label: 'Origin feat', value: ref.origin_feat_slug ? featLabel(ref.origin_feat_slug) : 'None listed' },
    { label: 'Skills', value: ref.skill_proficiencies.map(skillLabel).join(', ') || 'None listed' },
  ];
}

export function speciesFacts(ref: SpeciesRef): CardFact[] {
  const facts: CardFact[] = [{ label: 'Speed', value: `${ref.speed.walk} ft` }];
  if (ref.traits?.length) facts.push({ label: 'Traits', value: ref.traits.join(', ') });
  return facts;
}

export function subclassFacts(ref: SubclassRef): CardFact[] {
  return ref.features.length > 0 ? [{ label: 'Features', value: ref.features.join(', ') }] : [];
}

/** Card data for each option; `refs` is keyed by option value and `facts` turns a ref into its facts. */
export function buildCards<R>(options: PickOption[], refs: Record<string, R>, facts: (ref: R) => CardFact[]): PickCard[] {
  return options
    .filter((o) => o.value.trim() !== '')
    .map((o) => {
      const full = o.summary?.trim() ?? '';
      const short = trimSummary(full);
      const ref = refs[o.value];
      return {
        value: o.value,
        ...(o.detail ? { badge: o.detail } : {}),
        short,
        ...(full.length > short.length ? { more: full } : {}),
        facts: ref ? facts(ref) : [],
      };
    });
}
