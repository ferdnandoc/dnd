import { describe, expect, it } from 'vitest';
import { parseMonsterAction } from '@/lib/monsterActions';

describe('parseMonsterAction markdown save lines (R7)', () => {
  it('reads "_Dexterity Saving Throw:_ DC 17" inside a reaction (Stone Giant Deflect Missile)', () => {
    const a = parseMonsterAction({
      name: 'Deflect Missile',
      desc: '_Trigger:_ x. _Response:_ y. _Dexterity Saving Throw:_ DC 17, one creature. Failure: 11 (1d10 + 6) Force damage.',
    });
    expect(a?.parsed).toEqual({
      kind: 'save',
      ability: 'dex',
      dc: 17,
      damage: [{ dice: '1d10+6', type: 'force', conditional: false }],
      halfOnSuccess: false,
      source: 'text',
    });
  });

  it('reads "_Response--Wisdom Saving Throw:_ DC 15" as a save without damage (Chain Devil)', () => {
    const a = parseMonsterAction({
      name: 'Unnerving Gaze',
      desc: '_Response––Wisdom Saving Throw:_ DC 15, the triggering creature. _Failure:_ Frightened.',
    });
    expect(a?.parsed).toMatchObject({ kind: 'save', ability: 'wis', dc: 15, damage: [] });
  });
});
