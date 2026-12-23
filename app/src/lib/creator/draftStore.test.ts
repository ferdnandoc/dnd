import { describe, expect, it } from 'vitest';
import { emptyDraft } from './steps';
import {
  DRAFT_MAX_AGE_MS,
  DRAFT_MAX_CHARS,
  draftStorageKey,
  isBlankSnapshot,
  parseSnapshot,
  savedAgo,
  serializeSnapshot,
  type CreatorSnapshot,
} from './draftStore';
import { EMPTY_MANUAL_BACKGROUND, EMPTY_MANUAL_CLASS, EMPTY_MANUAL_SPECIES } from './manual';

const NOW = 1_800_000_000_000;

const snap = (over: Partial<CreatorSnapshot> = {}): CreatorSnapshot => ({
  draft: emptyDraft(),
  names: { species: '', cls: '', bg: '', sub: '' },
  pickedIn: { species: 'all', cls: 'all', bg: 'all', sub: 'all' },
  manualSpecies: { ...EMPTY_MANUAL_SPECIES },
  manualClass: { ...EMPTY_MANUAL_CLASS },
  manualBg: { ...EMPTY_MANUAL_BACKGROUND },
  ...over,
});
const filled = () =>
  snap({
    names: { species: 'Elf', cls: 'Wizard', bg: 'Sage', sub: 'Evoker' },
    draft: {
      ...emptyDraft(),
      name: 'Mira',
      classSlug: 'srd_wizard',
      subclassSlug: 'srd_evoker',
      abilityMethod: 'standard',
      baseScores: { str: 8, dex: 13, con: 14, int: 15, wis: 12, cha: 10 },
      bonusPlan: { mode: 'two-one', plusTwo: 'int', plusOne: 'con' },
      skillChoices: ['arcana', 'history'],
      cantrips: ['srd_fire-bolt'],
    },
  });

describe('draftStorageKey', () => {
  it('is per user, so a shared computer does not mix drafts', () => {
    expect(draftStorageKey('a')).not.toBe(draftStorageKey('b'));
  });
});

describe('isBlankSnapshot', () => {
  it('is blank for an untouched creator and not once something is chosen', () => {
    expect(isBlankSnapshot(snap())).toBe(true);
    expect(isBlankSnapshot(filled())).toBe(false);
  });
});

describe('serializeSnapshot and parseSnapshot', () => {
  it('writes nothing for a blank creator', () => {
    expect(serializeSnapshot(snap(), NOW)).toBeNull();
  });
  it('round-trips a filled creator', () => {
    const text = serializeSnapshot(filled(), NOW)!;
    const back = parseSnapshot(text, NOW + 60_000)!;
    expect(back.savedAt).toBe(NOW);
    expect(back.snapshot).toEqual(filled());
  });
  it('reads a draft saved before the subclass step existed', () => {
    const old = JSON.parse(serializeSnapshot(filled(), NOW)!);
    delete old.names.sub;
    delete old.pickedIn.sub;
    delete old.draft.subclassSlug;
    const { snapshot } = parseSnapshot(JSON.stringify(old), NOW)!;
    expect(snapshot.names).toEqual({ species: 'Elf', cls: 'Wizard', bg: 'Sage', sub: '' });
    expect(snapshot.pickedIn.sub).toBe('all');
    expect(snapshot.draft.subclassSlug).toBeNull();
  });
  it('drops a draft that is too old, from the future, or from another version', () => {
    const text = serializeSnapshot(filled(), NOW)!;
    expect(parseSnapshot(text, NOW + DRAFT_MAX_AGE_MS + 1)).toBeNull();
    expect(parseSnapshot(text, NOW - 2 * 24 * 60 * 60 * 1000)).toBeNull();
    expect(parseSnapshot(text.replace('"v":1', '"v":2'), NOW)).toBeNull();
  });
  it('gives null for garbage, empty and oversized input', () => {
    expect(parseSnapshot(null, NOW)).toBeNull();
    expect(parseSnapshot('', NOW)).toBeNull();
    expect(parseSnapshot('{not json', NOW)).toBeNull();
    expect(parseSnapshot('[]', NOW)).toBeNull();
    expect(parseSnapshot('x'.repeat(DRAFT_MAX_CHARS + 1), NOW)).toBeNull();
  });
  it('writes a draft with every field at its cap', () => {
    const big = filled();
    big.draft.extraEquipment = 'x'.repeat(2000);
    big.draft.personality = { traits: 'x'.repeat(1000), ideals: 'x'.repeat(1000), bonds: 'x'.repeat(1000), flaws: 'x'.repeat(1000) };
    big.draft.skillChoices = Array.from({ length: 8 }, () => 'y'.repeat(60));
    // Still within the caps of each field, so this one is written; the limit only guards tampering.
    expect(serializeSnapshot(big, NOW)).not.toBeNull();
  });
  it('rebuilds every field with a type check, so tampered values cannot get in', () => {
    const evil = JSON.stringify({
      v: 1,
      savedAt: NOW,
      names: { species: 42, cls: 'Wizard', bg: { x: 1 } },
      pickedIn: { species: 'all', cls: 7 },
      draft: {
        name: 'A'.repeat(500),
        speciesSlug: 5,
        classSlug: 'srd_wizard',
        abilityMethod: 'hacked',
        baseScores: { str: 999, dex: 'x', con: 1.5, int: 15, extra: 3 },
        rolledPool: [3, 'a', 99, 4, 5, 6, 7, 8],
        bonusPlan: { mode: 'two-one', plusTwo: 'luck', plusOne: 'int' },
        skillChoices: ['arcana', 7, null],
        classEquipment: '',
        __proto__: { polluted: true },
        isAdmin: true,
      },
      manualClass: { hitDie: 20, saves: ['str', 'zzz', 'dex'], skillCount: 99, casterAbility: 'nope' },
      manualSpecies: { speed: -5 },
      manualBg: { abilities: 'str', skills: ['a', 1] },
    });
    const { snapshot } = parseSnapshot(evil, NOW)!;
    expect(snapshot.names).toEqual({ species: '', cls: 'Wizard', bg: '', sub: '' });
    expect(snapshot.pickedIn).toEqual({ species: 'all', cls: 'all', bg: 'all', sub: 'all' });
    expect(snapshot.draft.name).toHaveLength(80);
    expect(snapshot.draft.speciesSlug).toBeNull();
    expect(snapshot.draft.abilityMethod).toBe('point-buy');
    expect(snapshot.draft.baseScores).toEqual({ int: 15 });
    expect(snapshot.draft.rolledPool).toEqual([3, 4, 5, 6, 7, 8]);
    expect(snapshot.draft.bonusPlan).toBeNull();
    expect(snapshot.draft.skillChoices).toEqual(['arcana']);
    expect(snapshot.draft.classEquipment).toBeNull();
    expect(snapshot.draft).not.toHaveProperty('isAdmin');
    expect(snapshot.manualClass).toEqual({ hitDie: 8, saves: ['str', 'dex'], skillCount: 2, casterAbility: null });
    expect(snapshot.manualSpecies).toEqual({ speed: 30 });
    expect(snapshot.manualBg).toEqual({ abilities: [], skills: ['a'] });
  });
  it('gives null when nothing useful is left after cleaning', () => {
    const raw = JSON.stringify({ v: 1, savedAt: NOW, draft: { name: 12 }, names: {} });
    expect(parseSnapshot(raw, NOW)).toBeNull();
  });
});

describe('savedAgo', () => {
  it('reads naturally', () => {
    expect(savedAgo(NOW, NOW)).toBe('just now');
    expect(savedAgo(NOW - 60_000, NOW)).toBe('1 minute ago');
    expect(savedAgo(NOW - 5 * 60_000, NOW)).toBe('5 minutes ago');
    expect(savedAgo(NOW - 3 * 3_600_000, NOW)).toBe('3 hours ago');
    expect(savedAgo(NOW - 5 * 86_400_000, NOW)).toBe('5 days ago');
  });
});
