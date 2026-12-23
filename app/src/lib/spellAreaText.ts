// The area of a compendium spell. The structured `data.area` wins; the SRD catalog and the imported books do
// not fill it in, so the text is read instead ("each creature in a 20-foot-radius Sphere"). Pure, no I/O.
// A cube that does not start at the caster is marked as placed: the table asks for its point on the map.
import { parseActionArea } from '@/lib/monsterArea';
import { parseSpellArea, type SpellArea } from '@/lib/spellArea';

const HITS_MANY = /\b(?:each|every|all) (?:creatures?|targets?)\b|\bcreatures of your choice\b/i;
/** Web: the creatures standing in the cube save when their turn starts there. */
const ENTERS = /\bthe first time a creature enters\b/i;

/** A cube cast at a distance. Some books print the size of a cube as the range, so "originating from you" counts too. */
function withPlacement(area: SpellArea | null, spell: { description: string | null; range_text: string | null }): SpellArea | null {
  if (area?.shape !== 'cube') return area;
  const range = spell.range_text ?? '';
  if (/^(?:self|touch)/i.test(range) || /originat\w* from you/i.test(spell.description ?? '')) return area;
  const feet = /(\d+)\s*(?:feet|foot|ft)\b/i.exec(range);
  return { ...area, placed: { range_ft: feet ? Number(feet[1]) : null } };
}

export function spellAreaOf(spell: { data: unknown; description: string | null; range_text: string | null }): SpellArea | null {
  const stated = parseSpellArea(spell.data);
  if (stated) return withPlacement(stated, spell);
  const text = spell.description ?? '';
  if (!/saving throw/i.test(text)) return null;
  const area = withPlacement(parseActionArea(text), spell);
  if (!HITS_MANY.test(text) && !(area?.placed && ENTERS.test(text))) return null;
  // "Flame that fits within a 5-foot Cube" is a limit on the thing chosen, not the area of the spell.
  if (area?.placed && /\bfits? (?:with)?in an? \d+-foot cube/i.test(text)) return null;
  return area;
}
