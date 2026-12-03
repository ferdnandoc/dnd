import { describe, expect, it } from 'vitest';
import {
  amountFor,
  monsterActionRange,
  defaultApplyMode,
  defaultShow,
  outcomeText,
  parseDamageParts,
  shownResultText,
  statusText,
  suggestAttackMode,
  suggestDamage,
} from '@/lib/attackRules';

describe('suggestAttackMode', () => {
  const none = { attacker: [], target: [] } as const;

  it('is normal with no conditions', () => {
    expect(suggestAttackMode({ ...none, range: 'melee' })).toEqual({ mode: 'normal', reasons: [], autoCrit: false });
  });

  it.each(['blinded', 'paralyzed', 'petrified', 'restrained', 'stunned', 'unconscious'] as const)(
    'gives advantage against a %s target',
    (c) => {
      const r = suggestAttackMode({ attacker: [], target: [c], range: 'ranged' });
      expect(r.mode).toBe('advantage');
      expect(r.reasons[0]).toMatch(/^Advantage: Target is /);
    },
  );

  it('prone target: advantage in melee, disadvantage at range', () => {
    expect(suggestAttackMode({ attacker: [], target: ['prone'], range: 'melee' }).mode).toBe('advantage');
    expect(suggestAttackMode({ attacker: [], target: ['prone'], range: 'ranged' }).mode).toBe('disadvantage');
  });

  it('invisible target gives disadvantage, invisible attacker advantage', () => {
    expect(suggestAttackMode({ attacker: [], target: ['invisible'], range: 'melee' }).mode).toBe('disadvantage');
    expect(suggestAttackMode({ attacker: ['invisible'], target: [], range: 'melee' }).mode).toBe('advantage');
  });

  it.each(['blinded', 'frightened', 'poisoned', 'prone', 'restrained'] as const)('attacker %s attacks with disadvantage', (c) => {
    const r = suggestAttackMode({ attacker: [c], target: [], range: 'melee' });
    expect(r.mode).toBe('disadvantage');
    expect(r.reasons[0]).toMatch(/^Disadvantage: Attacker is /);
  });

  it('advantage and disadvantage cancel out and say so', () => {
    const r = suggestAttackMode({ attacker: ['poisoned'], target: ['restrained'], range: 'melee' });
    expect(r.mode).toBe('normal');
    expect(r.reasons).toContain('Advantage and disadvantage cancel out');
    expect(r.reasons).toHaveLength(3);
  });

  it('several sources of the same kind do not stack', () => {
    const r = suggestAttackMode({ attacker: [], target: ['blinded', 'stunned'], range: 'melee' });
    expect(r.mode).toBe('advantage');
    expect(r.reasons).toHaveLength(2);
  });

  it('conditions that change nothing are ignored', () => {
    expect(suggestAttackMode({ attacker: ['charmed', 'deafened', 'grappled'], target: ['charmed', 'incapacitated', 'deafened'], range: 'melee' }).mode).toBe('normal');
  });

  it('a melee hit on a paralyzed or unconscious target is automatically critical', () => {
    expect(suggestAttackMode({ attacker: [], target: ['paralyzed'], range: 'melee' }).autoCrit).toBe(true);
    expect(suggestAttackMode({ attacker: [], target: ['unconscious'], range: 'melee' }).autoCrit).toBe(true);
    expect(suggestAttackMode({ attacker: [], target: ['unconscious'], range: 'ranged' }).autoCrit).toBe(false);
    expect(suggestAttackMode({ attacker: [], target: ['stunned'], range: 'melee' }).autoCrit).toBe(false);
  });
});

describe('suggestDamage and amountFor', () => {
  const parts = [
    { type: 'fire', total: 7 },
    { type: 'slashing', total: 5 },
  ];
  const defenses = { resistances: ['fire'], immunities: [], vulnerabilities: ['slashing'] };

  it('applies each defense to its own part', () => {
    const s = suggestDamage(parts, defenses);
    expect(s.parts.map((p) => [p.applied, p.amount])).toEqual([['resisted', 3], ['vulnerable', 10]]);
    expect(s.sum).toBe(13);
  });

  it('the DM override replaces the automatic choice for one part only', () => {
    const s = suggestDamage(parts, defenses, ['normal', undefined]);
    expect(s.parts[0]).toMatchObject({ applied: 'normal', amount: 7 });
    expect(s.parts[1]).toMatchObject({ applied: 'vulnerable', amount: 10 });
  });

  it('immunity zeroes a part', () => {
    expect(suggestDamage(parts, { resistances: [], immunities: ['fire'], vulnerabilities: [] }).sum).toBe(5);
  });

  it('no defenses known (a character target): normal', () => {
    expect(suggestDamage(parts, null).sum).toBe(12);
  });

  it('half rounds down after the resistances; none is zero', () => {
    expect(amountFor('full', 13)).toBe(13);
    expect(amountFor('half', 13)).toBe(6);
    expect(amountFor('half', 1)).toBe(0);
    expect(amountFor('none', 13)).toBe(0);
    expect(amountFor('full', -4)).toBe(0);
  });

  it('defaults to none on a miss and full on a hit or unknown', () => {
    expect(defaultApplyMode(false)).toBe('none');
    expect(defaultApplyMode(true)).toBe('full');
    expect(defaultApplyMode(null)).toBe('full');
  });

  it('parses the stored damage and drops garbage', () => {
    expect(parseDamageParts([{ type: 'fire', total: 4.9, expression: '1d6' }, { total: 'x' }, null, { total: -3 }])).toEqual([
      { type: 'fire', total: 4, expression: '1d6' },
      { type: '', total: 0, expression: undefined },
    ]);
    expect(parseDamageParts('nope')).toEqual([]);
  });
});

describe('texts of the card', () => {
  it('outcome', () => {
    expect(outcomeText({ hit: true, crit: false, natural_roll: 12 })).toBe('Hit');
    expect(outcomeText({ hit: true, crit: true, natural_roll: 20 })).toBe('Critical hit');
    expect(outcomeText({ hit: false, crit: false, natural_roll: 3 })).toBe('Miss');
    expect(outcomeText({ hit: false, crit: false, natural_roll: 1 })).toBe('Miss (natural 1)');
    expect(outcomeText({ hit: null, crit: false, natural_roll: 9 })).toBe('The GM decides if it hits');
  });

  it('the shown line never carries a multiplier or hit points', () => {
    expect(shownResultText({ shown_kind: null, shown_amount: null, target_label: 'Goblin 1' })).toBeNull();
    expect(shownResultText({ shown_kind: 'hit', shown_amount: null, target_label: 'Goblin 1' })).toBe('The attack lands.');
    expect(shownResultText({ shown_kind: 'damage', shown_amount: 7, target_label: 'Aldric' })).toBe('Aldric takes 7 damage.');
    expect(shownResultText({ shown_kind: 'damage', shown_amount: 0, target_label: 'Aldric' })).toBe('Aldric takes no damage.');
    const all = ['hit', 'damage'].map((k) => shownResultText({ shown_kind: k, shown_amount: 3, target_label: 'X' }) ?? '').join(' ');
    expect(all).not.toMatch(/resist|immune|vulnerab|half|HP|hit points/i);
  });

  it('shows damage by default only for a character target that was hit', () => {
    expect(defaultShow(true, true)).toBe('damage');
    expect(defaultShow(true, null)).toBe('damage');
    expect(defaultShow(true, false)).toBe('none');
    expect(defaultShow(false, true)).toBe('none');
  });

  it('status waits for the confirmation only for a hit that is not resolved', () => {
    expect(statusText({ hit: true, resolved_at: null }, true)).toBe('Waiting for your confirmation');
    expect(statusText({ hit: true, resolved_at: null }, false)).toBe('Waiting for the GM');
    expect(statusText({ hit: false, resolved_at: null }, false)).toBeNull();
    expect(statusText({ hit: true, resolved_at: 'x' }, true)).toBeNull();
  });
});

describe('monsterActionRange', () => {
  it('reads the range from the action text', () => {
    expect(monsterActionRange('Melee Attack Roll: +4, reach 5 ft.')).toBe('melee');
    expect(monsterActionRange('Ranged Attack Roll: +4, range 80/320 ft.')).toBe('ranged');
    expect(monsterActionRange('Melee or Ranged Attack Roll: +4')).toBe('melee');
    expect(monsterActionRange('Melee Weapon Attack: +4 to hit')).toBe('melee');
    expect(monsterActionRange('Ranged Weapon Attack: +4 to hit')).toBe('ranged');
    expect(monsterActionRange('Scratch.')).toBe('melee');
  });
});
