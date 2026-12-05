// Extra ways to swing one equipped weapon: two hands (Versatile) and thrown. Pure, no I/O.
// The base attack comes from weaponAttack; a variant only changes name, dice and range.
import { weaponAttack, type InventoryEntry } from '@/lib/inventory';
import type { RangeKind } from '@/lib/attackRules';

export type WeaponVariantKind = 'one-hand' | 'two-hands' | 'thrown';

export type WeaponVariant = {
  kind: WeaponVariantKind;
  /** Suffix of the button name; empty for the plain attack. */
  suffix: '' | ' (two hands)' | ' (thrown)';
  damageDice: string;
  range: RangeKind;
  attack: NonNullable<ReturnType<typeof weaponAttack>>;
};

/** "Versatile (1d10)" gives "1d10"; a bare "Versatile" or a malformed value gives null. */
export function versatileDice(properties: readonly string[] | null | undefined): string | null {
  for (const p of properties ?? []) {
    const m = /^versatile\s*\(\s*(\d+d\d+)\s*\)$/i.exec(p.trim());
    if (m) return m[1].toLowerCase();
  }
  return null;
}

export function hasProperty(properties: readonly string[] | null | undefined, name: string): boolean {
  const n = name.toLowerCase();
  return (properties ?? []).some((p) => p.trim().toLowerCase().startsWith(n));
}

/**
 * The attacks one weapon offers. Thrown uses the same ability rule as a melee swing (Strength,
 * or Dexterity for Finesse), so only the range changes. A weapon with Ammunition is never thrown.
 */
export function weaponVariants(
  entry: InventoryEntry,
  ctx: { strModifier: number; dexModifier: number; proficiencyBonus: number },
  baseRange: RangeKind,
): WeaponVariant[] {
  const w = weaponAttack(entry, ctx);
  if (!w) return [];
  const props = entry.weapon?.properties ?? [];
  const out: WeaponVariant[] = [{ kind: 'one-hand', suffix: '', damageDice: w.damageDice, range: baseRange, attack: w }];
  const two = versatileDice(props);
  if (two && w.damageDice !== '' && two !== w.damageDice.toLowerCase()) {
    out.push({ kind: 'two-hands', suffix: ' (two hands)', damageDice: two, range: baseRange, attack: w });
  }
  if (hasProperty(props, 'thrown') && !hasProperty(props, 'ammunition') && w.damageDice !== '') {
    out.push({ kind: 'thrown', suffix: ' (thrown)', damageDice: w.damageDice, range: 'ranged', attack: w });
  }
  return out;
}
