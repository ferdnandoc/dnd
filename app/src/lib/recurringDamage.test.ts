import { describe, expect, it } from 'vitest';
import {
  buildEffectRow,
  damageSummary,
  dueEffects,
  durationRounds,
  effectLine,
  parseRecurringDamage,
  proposalDice,
  recurringErrorText,
  roundsLeft,
  type EffectLike,
} from './recurringDamage';

function ok(r: ReturnType<typeof parseRecurringDamage>) {
  if (r.status !== 'ok') throw new Error(`expected ok, got ${JSON.stringify(r)}`);
  return r;
}

describe('parseRecurringDamage', () => {
  it('reads Acid Arrow: later damage at the end of its next turn, once, scaling by slot', () => {
    const r = ok(
      parseRecurringDamage({
        description:
          'Make a ranged spell attack against the target. On a hit, the target takes 4d4 Acid damage and 2d4 Acid damage at the end of its next turn. On a miss, the arrow splashes the target with acid for half as much of the initial damage only.',
        higher_levels: 'The damage (both initial and later) increases by 1d4 for each spell slot level above 2.',
        duration: 'instantaneous',
      }),
    );
    expect(r.proposals).toHaveLength(1);
    const p = r.proposals[0];
    expect([p.trigger, p.dice, p.damageType, p.uses, p.save]).toEqual(['end', '2d4', 'acid', 1, null]);
    expect(r.durationRounds).toBeNull();
    expect(proposalDice(p, 2)).toBe('2d4');
    expect(proposalDice(p, 4)).toBe('4d4');
  });

  it('takes the later dice of the 2024 "4d4;2d4" scaling', () => {
    const r = ok(
      parseRecurringDamage({
        description: 'On a hit, the target takes 4d4 Acid damage and 2d4 Acid damage at the end of its next turn.',
        higher_levels: '**Using a Higher-Level Spell Slot.**\n\nThe damage (both initial and later) increases by 4d4;2d4 for each spell slot level above 2.',
      }),
    );
    expect(r.proposals[0].perSlot).toEqual({ dice: '2d4', above: 2 });
  });

  it('reads Hunger of Hadar: start with no save, end with a Dexterity save and no half', () => {
    const r = ok(
      parseRecurringDamage({
        description:
          'Any creature that starts its turn in the area takes 2d6 Cold damage. Any creature that ends its turn there must succeed on a Dexterity saving throw or take 2d6 Acid damage from otherworldly tentacles.',
        duration: 'Concentration, up to 1 minute',
      }),
    );
    const [start, end] = r.proposals;
    expect([start.trigger, start.damageType, start.save]).toEqual(['start', 'cold', null]);
    expect([end.trigger, end.damageType, end.save]).toEqual(['end', 'acid', { ability: 'dex', halfOnSave: false, ends: false }]);
    expect(r.durationRounds).toBe(10);
  });

  it('reads Spirit Guardians: trigger and save in one sentence, damage in the next, type to choose', () => {
    const r = ok(
      parseRecurringDamage({
        description:
          'Whenever a creature enters the Emanation or ends its turn there, the creature must make a Wisdom saving throw. On a failed save, the creature takes 3d8 Radiant damage (if you are good or neutral) or 3d8 Necrotic damage (if you are evil). On a successful save, the creature takes half as much damage.',
        higher_levels: 'The damage increases by 1d8 for each spell slot level above 3.',
      }),
    );
    expect(r.proposals.map((p) => p.trigger).sort()).toEqual(['end', 'enter']);
    expect(r.proposals[0].typeOptions).toEqual(['radiant', 'necrotic']);
    expect(r.proposals[0].save).toEqual({ ability: 'wis', halfOnSave: true, ends: false });
    expect(r.warnings.join(' ')).toMatch(/choose the damage type/);
  });

  it('reads Moonbeam: "this save" points back to the Constitution save and to the damage', () => {
    const r = ok(
      parseRecurringDamage({
        description:
          "When the Cylinder appears, each creature in it makes a Constitution saving throw. On a failed save, a creature takes 2d10 Radiant damage. On a successful save, a creature takes half as much damage only. A creature also makes this save when it enters the spell's area or ends its turn there. A creature makes this save only once per turn.",
      }),
    );
    expect(r.proposals.map((p) => [p.trigger, p.dice, p.save?.ability, p.save?.halfOnSave])).toEqual([
      ['end', '2d10', 'con', true],
      ['enter', '2d10', 'con', true],
    ]);
  });

  it('reads Wall of Fire: "the same damage" has no save', () => {
    const r = ok(
      parseRecurringDamage({
        description:
          'When the wall appears, each creature in its area makes a Dexterity saving throw, taking 5d8 Fire damage on a failed save. One side of the wall deals 5d8 Fire damage to each creature that ends its turn within 10 feet of that side. A creature takes the same damage when it enters the wall for the first time on a turn or ends its turn there.',
      }),
    );
    expect(r.proposals.map((p) => [p.trigger, p.dice, p.save])).toEqual([
      ['end', '5d8', null],
      ['enter', '5d8', null],
    ]);
  });

  it('reads Heat Metal as a caster-turn effect', () => {
    const r = ok(
      parseRecurringDamage({
        description:
          'Any creature in physical contact with the object takes 2d8 Fire damage when you cast the spell. Until the spell ends, you can take a Bonus Action on each of your later turns to deal this damage again if the object is within range.',
        duration: 'Concentration, up to 1 minute',
      }),
    );
    expect(r.proposals[0]).toMatchObject({ trigger: 'start', turnOwner: 'source', dice: '2d8', damageType: 'fire' });
    expect(r.warnings.join(' ')).toMatch(/caster/);
  });

  it('reads Sickening Radiance (start of turn, Constitution save, no half)', () => {
    const r = ok(
      parseRecurringDamage({
        description:
          "When a creature moves into the spell's area for the first time on a turn or starts its turn there, that creature must succeed on a Constitution saving throw or take 4d10 radiant damage.",
        duration: 'Concentration, up to 10 minute',
      }),
    );
    expect(r.proposals.map((p) => p.trigger).sort()).toEqual(['enter', 'start']);
    expect(r.proposals[0].save).toEqual({ ability: 'con', halfOnSave: false, ends: false });
    expect(r.durationRounds).toBe(100);
  });

  it('refuses when a trigger has no damage roll it can be tied to', () => {
    const r = parseRecurringDamage({
      description: 'The target takes 2d6 Fire damage. At the end of each of its turns, the target makes a Wisdom saving throw, ending the spell on a success.',
    });
    expect(r.status).toBe('refused');
  });

  it('says none for a spell without a turn trigger and for empty text', () => {
    expect(parseRecurringDamage({ description: 'A bolt of fire deals 8d6 Fire damage to each creature in the area.' }).status).toBe('none');
    expect(parseRecurringDamage({ description: null }).status).toBe('none');
  });

  it('warns when scaling cannot be read', () => {
    const r = ok(
      parseRecurringDamage({
        description: 'Any creature that starts its turn in the area takes 2d6 Cold damage.',
        higher_levels: 'When you cast this using a higher slot, the area also deals 3d6 extra.',
      }),
    );
    expect(r.warnings.join(' ')).toMatch(/scaling/);
  });
});

describe('durationRounds', () => {
  it('converts rounds, minutes and hours; caps at 600', () => {
    expect(durationRounds('Concentration, up to 1 minute')).toBe(10);
    expect(durationRounds('3 rounds')).toBe(3);
    expect(durationRounds('8 hours')).toBe(600);
    expect(durationRounds('Instantaneous')).toBeNull();
    expect(durationRounds(null)).toBeNull();
  });
});

describe('buildEffectRow', () => {
  const base = {
    targetId: 't',
    sourceId: null,
    label: ' Acid Arrow ',
    dice: '2d4',
    damageType: 'Acid',
    trigger: 'end' as const,
    turnOwner: 'target' as const,
    rounds: 2,
    currentRound: 3,
    uses: 1,
    save: null,
  };
  it('builds the row with the end round counted from the current one', () => {
    const r = buildEffectRow(base);
    if ('error' in r) throw new Error(r.error);
    expect(r.row.ends_round).toBe(4);
    expect(r.row.label).toBe('Acid Arrow');
    expect(damageSummary(r.row.damage)).toBe('2d4 acid');
    expect(r.row.save_ability).toBeNull();
  });
  it('rejects bad dice, rounds, DC and a caster-turn effect without a caster', () => {
    expect('error' in buildEffectRow({ ...base, dice: 'abc' })).toBe(true);
    expect('error' in buildEffectRow({ ...base, rounds: 0 })).toBe(true);
    expect('error' in buildEffectRow({ ...base, save: { ability: 'dex', dc: 99, ends: false, halfOnSave: true } })).toBe(true);
    expect('error' in buildEffectRow({ ...base, turnOwner: 'source' })).toBe(true);
    expect('error' in buildEffectRow({ ...base, label: ' ' })).toBe(true);
  });
});

describe('dueEffects', () => {
  const mk = (over: Partial<EffectLike>): EffectLike => ({
    id: 'e',
    label: 'X',
    damage: [{ type: 'fire', terms: [{ type: 'dice', sign: 1, count: 1, sides: 6, keep: null }] }],
    trigger: 'start',
    turn_owner: 'target',
    ends_round: 5,
    uses_left: null,
    target_combatant_id: 'a',
    source_combatant_id: 'c',
    save_ability: null,
    save_dc: null,
    save_ends: false,
    ...over,
  });
  it('lists the start and end effects of the combatant whose turn it is', () => {
    const effects = [mk({ id: '1' }), mk({ id: '2', trigger: 'end' }), mk({ id: '3', target_combatant_id: 'b' }), mk({ id: '4', trigger: 'enter' })];
    const due = dueEffects(effects, { round: 2, currentId: 'a' }, new Set());
    expect(due.start.map((e) => e.id)).toEqual(['1']);
    expect(due.end.map((e) => e.id)).toEqual(['2']);
  });
  it('follows the caster for a caster-turn effect', () => {
    const e = mk({ id: '5', turn_owner: 'source' });
    expect(dueEffects([e], { round: 1, currentId: 'c' }, new Set()).start).toHaveLength(1);
    expect(dueEffects([e], { round: 1, currentId: 'a' }, new Set()).start).toHaveLength(0);
  });
  it('skips what already has a card this round, expired effects and setup', () => {
    const e = mk({ id: '6' });
    expect(dueEffects([e], { round: 2, currentId: 'a' }, new Set(['6'])).start).toHaveLength(0);
    expect(dueEffects([e], { round: 6, currentId: 'a' }, new Set()).start).toHaveLength(0);
    expect(dueEffects([e], { round: 0, currentId: 'a' }, new Set()).start).toHaveLength(0);
    expect(dueEffects([e], { round: 2, currentId: null }, new Set()).start).toHaveLength(0);
  });
});

describe('texts', () => {
  it('counts rounds left including the current one', () => {
    expect(roundsLeft(4, 3)).toBe(2);
    expect(roundsLeft(4, 4)).toBe(1);
    expect(roundsLeft(4, 5)).toBe(0);
  });
  it('describes an effect without any rolled number', () => {
    const line = effectLine(
      {
        id: 'e',
        label: 'Moonbeam',
        damage: [{ type: 'radiant', terms: [{ type: 'dice', sign: 1, count: 2, sides: 10, keep: null }] }],
        trigger: 'start',
        turn_owner: 'target',
        ends_round: 5,
        uses_left: null,
        target_combatant_id: 'a',
        source_combatant_id: null,
        save_ability: 'con',
        save_dc: 14,
        save_ends: false,
      },
      4,
    );
    expect(line).toBe('Moonbeam: 2d10 radiant, start of turn, DC 14 CON save, 2 rounds left');
  });
  it('maps server errors', () => {
    expect(recurringErrorText('already rolled this round')).toMatch(/already/);
    expect(recurringErrorText('invalid recurring effect')).toMatch(/cannot be rolled/);
    expect(recurringErrorText(undefined)).toMatch(/Could not/);
  });
});
