import { describe, expect, it } from 'vitest';
import { SUGGESTIONS, visibleSuggestions } from './suggestions';

describe('visibleSuggestions', () => {
  it('shows only the names that are available, for the class "head first" suggestion', () => {
    const r = visibleSuggestions('class', ['Barbarian']);
    expect(r).toEqual([{ text: 'I like rushing into the fight head first.', names: ['Barbarian'] }]);
  });

  it('drops a suggestion whose names are all absent', () => {
    const r = visibleSuggestions('class', ['Barbarian']);
    expect(r.map((s) => s.text)).not.toContain('I want magic to control and destroy.');
  });

  it('returns nothing when no suggested name is available', () => {
    expect(visibleSuggestions('species', [])).toEqual([]);
  });

  it('keeps the full suggestion list for a step when every name is available', () => {
    const all = [...SUGGESTIONS.background.flatMap((s) => s.names)];
    expect(visibleSuggestions('background', all)).toEqual(SUGGESTIONS.background);
  });
});

describe('SUGGESTIONS', () => {
  it('has the exact class content', () => {
    expect(SUGGESTIONS.class).toEqual([
      { text: 'I like rushing into the fight head first.', names: ['Barbarian', 'Fighter'] },
      { text: 'I want magic to control and destroy.', names: ['Wizard', 'Sorcerer', 'Warlock'] },
      { text: 'I want to protect and help my party.', names: ['Cleric', 'Bard', 'Paladin'] },
      { text: 'I like working from the shadows.', names: ['Rogue', 'Ranger', 'Monk'] },
    ]);
  });

  it('has the exact species content', () => {
    expect(SUGGESTIONS.species).toEqual([
      { text: 'I like innate magic.', names: ['Elf', 'Tiefling', 'Gnome'] },
      { text: 'I want to be tough and strong.', names: ['Dwarf', 'Goliath', 'Orc'] },
      { text: 'I want to be versatile.', names: ['Human', 'Halfling'] },
    ]);
  });

  it('has the exact background content', () => {
    expect(SUGGESTIONS.background).toEqual([
      { text: 'I learned from books and temples.', names: ['Sage', 'Acolyte', 'Scribe'] },
      { text: 'I grew up the hard way.', names: ['Soldier', 'Criminal', 'Guard'] },
      { text: 'I lived on the road.', names: ['Merchant', 'Entertainer', 'Wayfarer'] },
    ]);
  });
});
