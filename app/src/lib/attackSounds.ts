/**
 * Short sounds when an attack hits or a spell works. The files are in public/sounds, all from OpenGameArt under
 * CC0 1.0 (public domain); credits are on /credits.
 */
import { parseDamageParts } from './attackRules';
import type { AttackCardRow } from './useCombatAttacks';

export type AttackSound = 'slash' | 'pierce' | 'arrow' | 'blunt' | 'bite' | 'fire' | 'cold' | 'lightning' | 'thunder' | 'acid' | 'necrotic' | 'radiant' | 'arcane';

/** How many files each sound has: `/sounds/<sound>-<n>.mp3`, from 1. */
export const ATTACK_SOUND_FILES: Record<AttackSound, number> = {
  slash: 3,
  pierce: 2,
  arrow: 2,
  blunt: 3,
  bite: 3,
  fire: 3,
  cold: 3,
  lightning: 2,
  thunder: 2,
  acid: 2,
  necrotic: 3,
  radiant: 2,
  arcane: 3,
};

/** The columns of an attack card that decide the sound. Every one of them is shown to the table on a public card. */
export type SoundCard = Pick<
  AttackCardRow,
  'id' | 'visibility' | 'kind' | 'recurring_effect_id' | 'hit' | 'save_success' | 'shown_kind' | 'shown_amount' | 'label' | 'range_kind' | 'damage'
>;
export const SOUND_CARD_COLUMNS = 'id, visibility, kind, recurring_effect_id, hit, save_success, shown_kind, shown_amount, label, range_kind, damage';

/** True when the card tells the whole table that the attack hit or the spell worked. */
export function cardLands(card: SoundCard): boolean {
  if (card.visibility !== 'public' || card.kind === 'recurring' || card.recurring_effect_id !== null) return false;
  if (card.kind === 'auto') return true;
  if (card.kind === 'save' && card.save_success !== null) return !card.save_success;
  if (card.hit === true) return true;
  // The game master decided, and showed the result.
  return card.shown_kind === 'hit' || (card.shown_amount ?? 0) > 0;
}

const BY_DAMAGE: Record<string, AttackSound> = {
  slashing: 'slash',
  piercing: 'pierce',
  bludgeoning: 'blunt',
  fire: 'fire',
  cold: 'cold',
  lightning: 'lightning',
  thunder: 'thunder',
  acid: 'acid',
  poison: 'acid',
  necrotic: 'necrotic',
  radiant: 'radiant',
  force: 'arcane',
  psychic: 'arcane',
};
const PHYSICAL = ['slashing', 'piercing', 'bludgeoning'];
const NATURAL_WEAPON = /\b(bite|claws?|fangs?|talons?|beak|gore|tusks?|mordida|garras?)\b/i;

/** The sound of the weapon or of the spell. A flaming sword sounds like a sword. */
export function attackSound(card: SoundCard): AttackSound {
  const types = parseDamageParts(card.damage)
    .map((p) => p.type.trim().toLowerCase())
    .filter((t) => t in BY_DAMAGE);
  if (card.kind !== 'attack') return BY_DAMAGE[types[0]] ?? 'arcane';
  const physical = types.find((t) => PHYSICAL.includes(t));
  if (types.length > 0 && !physical) return BY_DAMAGE[types[0]];
  if (card.range_kind === 'ranged') return !physical || physical === 'piercing' ? 'arrow' : BY_DAMAGE[physical];
  if (NATURAL_WEAPON.test(card.label)) return 'bite';
  return physical ? BY_DAMAGE[physical] : 'slash';
}

/** The file of a card. The id picks among the variations, so the whole table hears the same one. */
export function attackSoundUrl(card: SoundCard): string {
  const sound = attackSound(card);
  let sum = 0;
  for (const c of card.id) sum += c.charCodeAt(0);
  return `/sounds/${sound}-${(sum % ATTACK_SOUND_FILES[sound]) + 1}.mp3`;
}

/**
 * Decides, card by card, what is heard now. A card sounds once, when it goes from "nobody knows yet" to "it
 * worked". One that was already decided when this device arrived, or that was ever secret, never does.
 */
export class AttackSoundQueue {
  private waiting = new Set<string>();
  private played = new Set<string>();

  /** The cards that existed before: remembers the ones still open. */
  load(cards: SoundCard[]): void {
    // Events may have come while the cards were being read: what they said is newer.
    for (const c of cards) if (c.visibility === 'public' && !cardLands(c) && !this.played.has(c.id)) this.waiting.add(c.id);
  }

  /** Returns the file to play, or null. */
  next(event: 'INSERT' | 'UPDATE', card: SoundCard): string | null {
    if (event === 'UPDATE' && !this.waiting.has(card.id)) return null;
    if (cardLands(card)) {
      this.waiting.delete(card.id);
      this.played.add(card.id);
      return attackSoundUrl(card);
    }
    if (card.visibility === 'public') this.waiting.add(card.id);
    return null;
  }
}

export type SoundCredit = { sounds: string; name: string; author: string; slug: string };
export const ATTACK_SOUND_CREDITS: SoundCredit[] = [
  { sounds: 'fire, cold, lightning, thunder, radiant, daggers and blunt weapons', name: '150 Combat Sound Effects', author: 'untamedpixels (sounds by lentikula and Kenney)', slug: '150-combat-sound-effects' },
  { sounds: 'swords', name: '3 Melee sounds', author: 'remaxim', slug: '3-melee-sounds' },
  { sounds: 'swords', name: '20 Sword Sound Effects', author: 'StarNinjas', slug: '20-sword-sound-effects-attacks-and-clashes' },
  { sounds: 'bows', name: 'Battle Sound Effects', author: 'Ogrebane', slug: 'battle-sound-effects' },
  { sounds: 'bows', name: 'Superpowers assets sound effects', author: 'MedicineStorm', slug: 'superpowers-assets-sound-effects' },
  { sounds: 'bites and claws', name: 'RPG Sound Pack', author: 'artisticdude', slug: 'rpg-sound-pack' },
  { sounds: 'acid and poison', name: '80 CC0 RPG SFX', author: 'rubberduck', slug: '80-cc0-rpg-sfx' },
  { sounds: 'necrotic', name: '3 dark magic spells', author: 'qubodup', slug: '3-dark-magic-spells' },
  { sounds: 'other magic', name: 'Magic Spell SFX', author: 'JaggedStone', slug: 'magic-spell-sfx' },
];
