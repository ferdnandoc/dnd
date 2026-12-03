import { describe, expect, it } from 'vitest';
import { backgroundFacts, buildCards, cardSummary, classFacts, plainText, speciesFacts, trimSummary } from './cards';

describe('trimSummary', () => {
  it('keeps short text', () => expect(trimSummary('  A short   text. ')).toBe('A short text.'));
  it('cuts on a word boundary within the limit', () => {
    const t = trimSummary('word '.repeat(60), 140);
    expect(t.length).toBeLessThanOrEqual(140);
    expect(t.endsWith('...')).toBe(true);
    expect(t.slice(0, -3)).toMatch(/word$/);
  });
  it('hard cuts a single long word', () => expect(trimSummary('x'.repeat(300), 20)).toBe(`${'x'.repeat(17)}...`));
});

describe('plainText and cardSummary', () => {
  it('strips markdown', () => expect(plainText('## Title\n\n- **Bold** [link](http://x) item')).toBe('Title Bold link item'));
  it('prefers the summary, falls back to the description', () => {
    expect(cardSummary('Sum', 'Desc')).toBe('Sum');
    expect(cardSummary('', '**Flight.** You can fly')).toBe('Flight. You can fly');
    expect(cardSummary(null, null)).toBe('');
  });
});

describe('buildCards', () => {
  const long = `${'Lorem ipsum '.repeat(30)}end`;
  it('builds short text, badge, more and facts', () => {
    const cards = buildCards(
      [{ value: 'Elf', detail: 'PHB, 2014', summary: long }, { value: 'Orc' }, { value: ' ' }],
      { Elf: { slug: 'elf', name: 'Elf', speed: { walk: 30 } } },
      speciesFacts,
    );
    expect(cards).toHaveLength(2);
    expect(cards[0].badge).toBe('PHB, 2014');
    expect(cards[0].short.length).toBeLessThanOrEqual(140);
    expect(cards[0].more).toBe(long.trim());
    expect(cards[0].facts).toEqual([{ label: 'Speed', value: '30 ft' }]);
    expect(cards[1]).toEqual({ value: 'Orc', short: '', facts: [] });
  });
  it('omits more when the text fits', () => {
    expect(buildCards([{ value: 'A', summary: 'Tiny' }], {}, speciesFacts)[0].more).toBeUndefined();
  });
});

describe('facts', () => {
  it('class: primary ability and hit die', () => {
    const ref = { slug: 'c', name: 'C', hit_die: 8, primary_abilities: ['con', 'int'], saving_throw_proficiencies: [], skill_choices: { count: 2, from: [] }, starting_equipment: [] } as never;
    expect(classFacts(ref).map((f) => f.value)).toEqual(['Constitution, Intelligence', 'd8']);
  });
  it('background: origin feat and skills', () => {
    const ref = { slug: 'b', name: 'B', skill_proficiencies: ['insight'], ability_score_options: [], origin_feat_slug: 'bk_magic-initiate', starting_equipment: [] } as never;
    expect(backgroundFacts(ref)).toEqual([
      { label: 'Origin feat', value: 'magic initiate' },
      { label: 'Skills', value: 'Insight' },
    ]);
  });
});
