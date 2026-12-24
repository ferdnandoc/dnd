import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ATTACK_SOUND_FILES, attackSound, attackSoundUrl, AttackSoundQueue, cardLands, type SoundCard } from './attackSounds';

const card = (over: Partial<SoundCard> = {}): SoundCard => ({
  id: 'a1',
  visibility: 'public',
  kind: 'attack',
  recurring_effect_id: null,
  hit: true,
  save_success: null,
  shown_kind: null,
  shown_amount: null,
  label: 'Longsword',
  range_kind: 'melee',
  damage: [{ type: 'slashing', total: 7 }],
  ...over,
});
const dealing = (...types: string[]) => types.map((type) => ({ type, total: 3 }));

it('has exactly the files it names', () => {
  const named = Object.entries(ATTACK_SOUND_FILES).flatMap(([s, n]) => Array.from({ length: n }, (_, i) => `${s}-${i + 1}.mp3`));
  expect(readdirSync(join(__dirname, '../../public/sounds')).sort()).toEqual(named.sort());
});

describe('cardLands', () => {
  it.each([
    ['a hit', {}, true],
    ['a miss', { hit: false }, false],
    ['a secret hit', { visibility: 'gm' }, false],
    ['a hit nobody confirmed', { hit: null }, false],
    ['a hit the game master showed', { hit: null, shown_kind: 'hit' }, true],
    ['damage the game master showed', { hit: null, shown_kind: 'damage', shown_amount: 4 }, true],
    ['no damage taken', { hit: null, shown_kind: 'damage', shown_amount: 0 }, false],
    ['a save not rolled yet', { kind: 'save', hit: null }, false],
    ['a failed save', { kind: 'save', hit: null, save_success: false }, true],
    ['half damage on a successful save', { kind: 'save', hit: null, save_success: true, shown_kind: 'damage', shown_amount: 4 }, false],
    ['a magic missile', { kind: 'auto', hit: null }, true],
    ['damage that repeats each turn', { kind: 'recurring', hit: null, shown_kind: 'damage', shown_amount: 4 }, false],
  ] as [string, Partial<SoundCard>, boolean][])('%s', (_, over, lands) => expect(cardLands(card(over))).toBe(lands));
});

describe('attackSound', () => {
  it.each([
    ['slash', {}],
    ['slash', { damage: dealing('fire', 'Slashing') }],
    ['pierce', { label: 'Dagger', damage: dealing('piercing') }],
    ['arrow', { label: 'Longbow', range_kind: 'ranged', damage: dealing('piercing') }],
    ['blunt', { label: 'Sling', range_kind: 'ranged', damage: dealing('bludgeoning') }],
    ['blunt', { label: 'Unarmed Strike', damage: dealing('bludgeoning') }],
    ['bite', { label: 'Bite', damage: dealing('piercing', 'poison') }],
    ['fire', { label: 'Fire Bolt', range_kind: 'ranged', damage: dealing('fire') }],
    ['slash', { label: 'Homebrew', damage: [] }],
    ['cold', { kind: 'save', label: 'Cone of Cold', damage: dealing('cold') }],
    ['arcane', { kind: 'save', label: 'Hold Person', damage: [] }],
    ['arcane', { kind: 'auto', label: 'Magic Missile', damage: dealing('force') }],
  ] as [string, Partial<SoundCard>][])('%s: %o', (sound, over) => expect(attackSound(card(over))).toBe(sound));

  it('picks the same variation for the same card', () => {
    expect(attackSoundUrl(card())).toBe(attackSoundUrl(card()));
    expect(new Set(['a', 'b', 'c'].map((id) => attackSoundUrl(card({ id })))).size).toBe(3);
  });
});

describe('AttackSoundQueue', () => {
  it('plays a hit once', () => {
    const q = new AttackSoundQueue();
    expect(q.next('INSERT', card())).toMatch(/^\/sounds\/slash-\d\.mp3$/);
    q.load([card({ hit: null })]); // read before the hit, answered after it
    expect(q.next('UPDATE', card({ shown_kind: 'hit' }))).toBeNull();
  });

  it('waits for the save, also of a card made before this device arrived', () => {
    const save = card({ kind: 'save', hit: null, damage: dealing('fire') });
    const q = new AttackSoundQueue();
    q.load([save, card({ id: 'old' })]);
    expect(q.next('UPDATE', card({ id: 'old', shown_kind: 'hit' }))).toBeNull();
    expect(q.next('UPDATE', { ...save, save_success: false })).toMatch(/fire/);
    expect(q.next('UPDATE', { ...save, save_success: false, shown_kind: 'damage', shown_amount: 9 })).toBeNull();
  });

  it('never plays a secret roll, even when it is made public later', () => {
    const q = new AttackSoundQueue();
    expect(q.next('INSERT', card({ visibility: 'gm' }))).toBeNull();
    expect(q.next('UPDATE', card())).toBeNull();
    q.load([card({ id: 'b', visibility: 'gm', hit: null })]);
    expect(q.next('UPDATE', card({ id: 'b' }))).toBeNull();
  });
});
