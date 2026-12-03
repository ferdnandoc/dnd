import { describe, expect, it } from 'vitest';
import { attributesFromSheet, translateMacro } from './roll20Macro';

const attrs = attributesFromSheet({
  abilities: { str: { score: 16, modifier: 3 }, dex: { score: 8, modifier: -1 } },
  proficiencyBonus: 2,
  level: 3,
});

describe('translateMacro', () => {
  it('reads a plain /roll', () => {
    const r = translateMacro('/roll 2d6+3', attrs);
    expect(r.rolls).toEqual([{ label: 'Roll', expression: '2d6+3' }]);
    expect(r.whisper).toBeNull();
  });
  it('fills attribute references and fixes signs', () => {
    expect(translateMacro('/r 1d20+@{selected|strength_mod}+@{pb}', attrs).rolls[0].expression).toBe('1d20+3+2');
    expect(translateMacro('/r 1d20+@{dexterity_mod}', attrs).rolls[0].expression).toBe('1d20-1');
  });
  it('whispers to the GM', () => {
    expect(translateMacro('/gmroll 1d20', attrs).whisper).toBe('gm');
    expect(translateMacro('/w gm [[1d20]]', attrs).whisper).toBe('gm');
  });
  it('reads a template with labelled rolls', () => {
    const r = translateMacro('&{template:default} {{name=Longsword}} {{attack=[[1d20+@{strength_mod}+@{pb}]]}} {{damage=[[1d8+@{strength_mod}]]}}', attrs);
    expect(r.text).toBe('Longsword');
    expect(r.rolls).toEqual([
      { label: 'attack', expression: '1d20+3+2' },
      { label: 'damage', expression: '1d8+3' },
    ]);
    expect(r.warnings).toEqual([]);
  });
  it('reports unknown attributes instead of guessing', () => {
    const r = translateMacro('/r 1d20+@{selected|athletics_bonus}', attrs);
    expect(r.warnings[0]).toMatch(/Unknown attribute/);
  });
  it('refuses API commands, prompts and math functions', () => {
    expect(translateMacro('!power --dmg 3', attrs).warnings[0]).toMatch(/API/);
    expect(translateMacro('/r 1d20+?{Bonus|0}', attrs).warnings.join(' ')).toMatch(/Prompts/);
    const f = translateMacro('/r [[floor(@{level}/2)+1d6]]', attrs);
    expect(f.rolls).toEqual([]);
    expect(f.warnings.join(' ')).toMatch(/Cannot translate/);
  });
});
