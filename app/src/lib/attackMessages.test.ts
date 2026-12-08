import { describe, expect, it } from 'vitest';
import { attackMessageIds } from '@/lib/attackMessages';

const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';
const C = '33333333-3333-3333-3333-333333333333';

describe('attackMessageIds', () => {
  it('collects the attack roll and every damage roll of a card', () => {
    expect(
      attackMessageIds({
        attack_message_id: A,
        damage: [
          { type: 'slashing', total: 5, message_id: B },
          { type: 'fire', total: 3, message_id: C },
        ],
      }),
    ).toEqual([A, B, C]);
  });

  it('copes with a card without an attack roll (spell cards) and without damage', () => {
    expect(attackMessageIds({ attack_message_id: null, damage: [{ message_id: B }] })).toEqual([B]);
    expect(attackMessageIds({ attack_message_id: A, damage: [] })).toEqual([A]);
    expect(attackMessageIds({ attack_message_id: null, damage: null })).toEqual([]);
  });

  it('ignores malformed parts and repeated ids', () => {
    expect(attackMessageIds({ attack_message_id: A, damage: [null, 3, { message_id: 7 }, { message_id: A }, { message_id: B }, { message_id: B }] })).toEqual([A, B]);
  });
});
