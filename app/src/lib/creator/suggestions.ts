export type Suggestion = { text: string; names: string[] };

/** "Where to start?" prompts shown in the creator's side panel, per step. */
export const SUGGESTIONS: Record<'species' | 'class' | 'background', Suggestion[]> = {
  class: [
    { text: 'I like rushing into the fight head first.', names: ['Barbarian', 'Fighter'] },
    { text: 'I want magic to control and destroy.', names: ['Wizard', 'Sorcerer', 'Warlock'] },
    { text: 'I want to protect and help my party.', names: ['Cleric', 'Bard', 'Paladin'] },
    { text: 'I like working from the shadows.', names: ['Rogue', 'Ranger', 'Monk'] },
  ],
  species: [
    { text: 'I like innate magic.', names: ['Elf', 'Tiefling', 'Gnome'] },
    { text: 'I want to be tough and strong.', names: ['Dwarf', 'Goliath', 'Orc'] },
    { text: 'I want to be versatile.', names: ['Human', 'Halfling'] },
  ],
  background: [
    { text: 'I learned from books and temples.', names: ['Sage', 'Acolyte', 'Scribe'] },
    { text: 'I grew up the hard way.', names: ['Soldier', 'Criminal', 'Guard'] },
    { text: 'I lived on the road.', names: ['Merchant', 'Entertainer', 'Wayfarer'] },
  ],
};

/** Suggestions for a step, keeping only names present in `available` and dropping any left empty. */
export function visibleSuggestions(step: keyof typeof SUGGESTIONS, available: string[]): Suggestion[] {
  const present = new Set(available);
  return SUGGESTIONS[step]
    .map((s) => ({ text: s.text, names: s.names.filter((n) => present.has(n)) }))
    .filter((s) => s.names.length > 0);
}
