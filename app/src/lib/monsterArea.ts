// Area of a monster action ("each creature in a 15-foot Cone") and the save it asks for. Pure text reading,
// no I/O. The result has the same shape as the area of a spell (lib/spellArea.ts), so one list of targets
// serves both.
import type { AbilityKey } from '@/lib/dnd';
import { cleanActionText } from '@/lib/monsterActionText';
import type { MonsterAction } from '@/lib/monsterActions';
import { parseSpellArea, type SpellArea } from '@/lib/spellArea';

const SHAPES = 'cone|sphere|cube|cylinder|emanation|line';
const LONG_LINE = /(\d+)-foot-long[^.]{0,30}?\bline\b/i;
const SHAPE_AFTER_SIZE = new RegExp(`(\\d+)[- ]foot(?:[- ]radius)?(?:,\\s*\\d+[- ]foot[- ]?(?:high|tall))?[ -]+(${SHAPES})\\b`, 'i');

/** The area of an action description, or null when it names none. */
export function parseActionArea(desc: string): SpellArea | null {
  const text = cleanActionText(desc);
  const line = LONG_LINE.exec(text);
  if (line) return parseSpellArea({ area: { shape: 'line', size_ft: Number(line[1]) } });
  const m = SHAPE_AFTER_SIZE.exec(text);
  if (!m) return null;
  return parseSpellArea({ area: { shape: m[2].toLowerCase(), size_ft: Number(m[1]) } });
}

export type MonsterAreaAction = {
  name: string;
  area: SpellArea;
  ability: AbilityKey;
  dc: number;
  halfOnSuccess: boolean;
  damage: { type: string; dice: string; bonus: number }[];
};

/** A save action that hits an area (breath weapons and the like), or null for anything else. */
export function monsterAreaAction(action: MonsterAction): MonsterAreaAction | null {
  const p = action.parsed;
  if (p.kind !== 'save') return null;
  const area = parseActionArea(action.desc);
  if (!area) return null;
  return {
    name: action.name,
    area,
    ability: p.ability,
    dc: p.dc,
    halfOnSuccess: p.halfOnSuccess,
    damage: p.damage.filter((d) => !d.conditional).map((d) => ({ type: d.type.toLowerCase(), dice: d.dice, bonus: 0 })),
  };
}

/** The spell save DC a monster states in its Spellcasting text, or null. */
export function monsterSpellSaveDc(texts: readonly string[]): number | null {
  for (const raw of texts) {
    const m = /spell save DC\s*(\d{1,2})/i.exec(cleanActionText(raw));
    if (m) return Number(m[1]);
  }
  return null;
}
