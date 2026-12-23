// The area of a compendium spell. The structured `data.area` wins; the SRD catalog and the imported books do
// not fill it in, so the text is read instead ("each creature in a 20-foot-radius Sphere"). Pure, no I/O.
import { parseActionArea } from '@/lib/monsterArea';
import { parseSpellArea, type SpellArea } from '@/lib/spellArea';

const HITS_MANY = /\b(?:each|every|all) (?:creatures?|targets?)\b|\bcreatures of your choice\b/i;

export function spellAreaOf(spell: { data: unknown; description: string | null; range_text: string | null }): SpellArea | null {
  const stated = parseSpellArea(spell.data);
  if (stated) return stated;
  const text = spell.description ?? '';
  if (!/saving throw/i.test(text) || !HITS_MANY.test(text)) return null;
  const area = parseActionArea(text);
  // The template of a cube starts at the caster, which is only right for the spells cast from the self.
  if (area?.shape === 'cube' && !/^self/i.test(spell.range_text ?? '')) return null;
  return area;
}
