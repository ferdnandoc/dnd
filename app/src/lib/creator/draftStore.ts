import { ABILITIES, type AbilityKey } from '@/lib/dnd';
import type { AbilityMethod, CreatorDraft } from './build';
import { emptyDraft } from './steps';
import {
  EMPTY_MANUAL_BACKGROUND,
  EMPTY_MANUAL_CLASS,
  EMPTY_MANUAL_SPECIES,
  type ManualBackground,
  type ManualClass,
  type ManualSpecies,
} from './manual';

/**
 * A local, per-browser copy of the character being created, so that an expired session, a closed tab
 * or a wish to "log in and save later" does not lose the work. Pure: the screen reads and writes the
 * string, this file only turns state into text and text back into SAFE state.
 *
 * Local storage is untrusted input (any script on the page, or the user, can change it), so nothing
 * is trusted: every field is rebuilt from an empty draft with a type and size check, and a bad file
 * gives null. What comes back still goes through the normal creator validation before it is saved.
 * The draft holds only game choices, never a token or a password.
 */

export const DRAFT_VERSION = 1;
/** A draft older than this is dropped on read. */
export const DRAFT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
/** A stored draft bigger than this is ignored and never written. */
export const DRAFT_MAX_CHARS = 20000;

export const draftStorageKey = (userId: string) => `dnd-vtt:creator-draft:${userId}`;

type PickedIn = 'all' | string;

export type CreatorSnapshot = {
  draft: CreatorDraft;
  names: { species: string; cls: string; bg: string; sub: string };
  pickedIn: { species: PickedIn; cls: PickedIn; bg: PickedIn; sub: PickedIn };
  manualSpecies: ManualSpecies;
  manualClass: ManualClass;
  manualBg: ManualBackground;
};

const ABILITY_KEYS = ABILITIES.map((a) => a.key) as AbilityKey[];
const METHODS: AbilityMethod[] = ['manual', 'standard', 'point-buy', 'rolled'];
const HIT_DICE = [6, 8, 10, 12] as const;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');
const strOrNull = (v: unknown, max: number): string | null => (typeof v === 'string' && v.length > 0 ? v.slice(0, max) : null);
const int = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : null;
const strArr = (v: unknown, maxItems: number, maxLen: number): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, maxItems).map((x) => x.slice(0, maxLen)) : [];
const abilityKey = (v: unknown): AbilityKey | null => (typeof v === 'string' && (ABILITY_KEYS as string[]).includes(v) ? (v as AbilityKey) : null);
const abilityList = (v: unknown): AbilityKey[] =>
  Array.isArray(v) ? v.map(abilityKey).filter((k): k is AbilityKey => k !== null).slice(0, 6) : [];

function cleanScores(v: unknown): Partial<Record<AbilityKey, number>> {
  const out: Partial<Record<AbilityKey, number>> = {};
  if (!isObj(v)) return out;
  for (const k of ABILITY_KEYS) {
    const n = int(v[k], 1, 30);
    if (n !== null) out[k] = n;
  }
  return out;
}

function cleanBonusPlan(v: unknown): CreatorDraft['bonusPlan'] {
  if (!isObj(v)) return null;
  if (v.mode === 'one-each') return { mode: 'one-each' };
  const two = abilityKey(v.plusTwo);
  const one = abilityKey(v.plusOne);
  return v.mode === 'two-one' && two && one ? { mode: 'two-one', plusTwo: two, plusOne: one } : null;
}

function cleanDraft(v: unknown): CreatorDraft {
  const base = emptyDraft();
  if (!isObj(v)) return base;
  const p = isObj(v.personality) ? v.personality : {};
  const method = METHODS.find((m) => m === v.abilityMethod) ?? base.abilityMethod;
  return {
    name: str(v.name, 80),
    speciesSlug: strOrNull(v.speciesSlug, 200),
    backgroundSlug: strOrNull(v.backgroundSlug, 200),
    classSlug: strOrNull(v.classSlug, 200),
    subclassSlug: strOrNull(v.subclassSlug, 200),
    abilityMethod: method,
    baseScores: cleanScores(v.baseScores),
    rolledPool: Array.isArray(v.rolledPool)
      ? v.rolledPool.map((n) => int(n, 1, 30)).filter((n): n is number => n !== null).slice(0, 6)
      : [],
    bonusPlan: cleanBonusPlan(v.bonusPlan),
    skillChoices: strArr(v.skillChoices, 8, 60),
    classEquipment: strOrNull(v.classEquipment, 20),
    backgroundEquipment: strOrNull(v.backgroundEquipment, 20),
    cantrips: strArr(v.cantrips, 12, 120),
    spells: strArr(v.spells, 30, 120),
    alignment: str(v.alignment, 120),
    extraEquipment: str(v.extraEquipment, 2000),
    personality: {
      traits: str(p.traits, 1000),
      ideals: str(p.ideals, 1000),
      bonds: str(p.bonds, 1000),
      flaws: str(p.flaws, 1000),
    },
  };
}

function cleanManualSpecies(v: unknown): ManualSpecies {
  return isObj(v) ? { speed: int(v.speed, 0, 120) ?? EMPTY_MANUAL_SPECIES.speed } : { ...EMPTY_MANUAL_SPECIES };
}

function cleanManualClass(v: unknown): ManualClass {
  if (!isObj(v)) return { ...EMPTY_MANUAL_CLASS, saves: [] };
  const die = HIT_DICE.find((d) => d === v.hitDie) ?? EMPTY_MANUAL_CLASS.hitDie;
  return {
    hitDie: die,
    saves: abilityList(v.saves),
    skillCount: int(v.skillCount, 0, 6) ?? EMPTY_MANUAL_CLASS.skillCount,
    casterAbility: abilityKey(v.casterAbility),
  };
}

function cleanManualBg(v: unknown): ManualBackground {
  return isObj(v) ? { abilities: abilityList(v.abilities), skills: strArr(v.skills, 6, 60) } : { abilities: [], skills: [] };
}

/** True when nothing worth keeping has been chosen yet (so nothing is written and no banner is shown). */
export function isBlankSnapshot(s: CreatorSnapshot): boolean {
  const d = s.draft;
  return (
    !s.names.species.trim() &&
    !s.names.cls.trim() &&
    !s.names.bg.trim() &&
    !d.name.trim() &&
    d.skillChoices.length === 0 &&
    (d.cantrips ?? []).length === 0 &&
    (d.spells ?? []).length === 0 &&
    !(d.extraEquipment ?? '').trim()
  );
}

/** The text to store, or null when there is nothing to keep or it is too big. */
export function serializeSnapshot(s: CreatorSnapshot, now: number): string | null {
  if (isBlankSnapshot(s)) return null;
  const text = JSON.stringify({ v: DRAFT_VERSION, savedAt: now, ...s });
  return text.length > DRAFT_MAX_CHARS ? null : text;
}

/** What was stored, rebuilt field by field, or null when it is missing, old, from another version or damaged. */
export function parseSnapshot(raw: string | null | undefined, now: number): { snapshot: CreatorSnapshot; savedAt: number } | null {
  if (!raw || raw.length > DRAFT_MAX_CHARS) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObj(v) || v.v !== DRAFT_VERSION) return null;
  const savedAt = typeof v.savedAt === 'number' && Number.isFinite(v.savedAt) ? v.savedAt : null;
  if (savedAt === null || now - savedAt > DRAFT_MAX_AGE_MS || savedAt - now > 24 * 60 * 60 * 1000) return null;
  const names = isObj(v.names) ? v.names : {};
  const picked = isObj(v.pickedIn) ? v.pickedIn : {};
  const snapshot: CreatorSnapshot = {
    draft: cleanDraft(v.draft),
    names: { species: str(names.species, 120), cls: str(names.cls, 120), bg: str(names.bg, 120), sub: str(names.sub, 120) },
    pickedIn: { species: str(picked.species, 20) || 'all', cls: str(picked.cls, 20) || 'all', bg: str(picked.bg, 20) || 'all', sub: str(picked.sub, 20) || 'all' },
    manualSpecies: cleanManualSpecies(v.manualSpecies),
    manualClass: cleanManualClass(v.manualClass),
    manualBg: cleanManualBg(v.manualBg),
  };
  return isBlankSnapshot(snapshot) ? null : { snapshot, savedAt };
}

/** "Saved 5 minutes ago" for the banner. */
export function savedAgo(savedAt: number, now: number): string {
  const min = Math.max(0, Math.round((now - savedAt) / 60000));
  if (min < 1) return 'just now';
  if (min < 60) return `${min} ${min === 1 ? 'minute' : 'minutes'} ago`;
  const h = Math.round(min / 60);
  if (h < 48) return `${h} ${h === 1 ? 'hour' : 'hours'} ago`;
  const d = Math.round(h / 24);
  return `${d} days ago`;
}
