import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChatMessage } from '@/lib/types';
import { cardRollIds, RollStage, type StagedRoll } from './rollStage';

const message = (id: string, over: Partial<ChatMessage> = {}) =>
  ({ id, kind: 'roll', visibility: 'public', body: 'Attack', author_user_id: 'u', roll: { expression: '1d20', total: 7, terms: [] }, ...over }) as ChatMessage;

describe('RollStage', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('holds nothing while nobody plays the dice', async () => {
    const stage = new RollStage();
    stage.expect(['a']);
    stage.announce(message('a'));
    expect(stage.isHeld('a')).toBe(false);
    await stage.whenShown(['a']);
  });

  it('plays a roll once and holds its result until it is revealed', () => {
    const stage = new RollStage();
    const played: StagedRoll[] = [];
    stage.attach((r) => played.push(r));
    stage.announce(message('a', { visibility: 'gm' }));
    stage.announce(message('a'));
    expect(played.map((r) => [r.id, r.secret])).toEqual([['a', true]]);
    expect(stage.isHeld('a')).toBe(true);
    stage.reveal('a');
    expect(stage.isHeld('a')).toBe(false);
    stage.expect(['a']); // the card comes after its dice stopped
    expect(stage.isHeld('a')).toBe(false);
  });

  it('ignores messages that are not rolls', () => {
    const stage = new RollStage();
    const play = vi.fn();
    stage.attach(play);
    stage.announce(message('a', { kind: 'message', roll: null }));
    expect(play).not.toHaveBeenCalled();
  });

  it('tells who waits only when every roll of the card is shown', async () => {
    const stage = new RollStage();
    stage.attach(() => {});
    stage.announce(message('attack'));
    stage.announce(message('damage'));
    const seen = vi.fn();
    void stage.whenShown(['attack', 'damage']).then(seen);
    stage.reveal('attack');
    await Promise.resolve();
    expect(seen).not.toHaveBeenCalled();
    stage.reveal('damage');
    await Promise.resolve();
    expect(seen).toHaveBeenCalled();
  });

  it('never hides a result for good', () => {
    const stage = new RollStage();
    stage.attach(() => {});
    stage.expect(['lost']);
    stage.announce(message('stuck'));
    vi.advanceTimersByTime(1500);
    expect(stage.isHeld('lost')).toBe(false);
    expect(stage.isHeld('stuck')).toBe(true);
    vi.advanceTimersByTime(12000);
    expect(stage.isHeld('stuck')).toBe(false);
  });

  it('shows everything when the dice are turned off', () => {
    const stage = new RollStage();
    const stop = stage.attach(() => {});
    stage.announce(message('a'));
    stop();
    expect(stage.isHeld('a')).toBe(false);
  });
});

it('finds every roll of an attack card', () => {
  expect(cardRollIds({ attack_message_id: 'a', damage: [{ message_id: 'b' }, { total: 3 }, null] })).toEqual(['a', 'b']);
  expect(cardRollIds({ attack_message_id: null, damage: {} })).toEqual([]);
});
