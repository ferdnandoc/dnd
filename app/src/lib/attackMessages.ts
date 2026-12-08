/**
 * The chat messages (dice rolls) that belong to an attack card: the attack roll
 * (attack_message_id) and one message per damage part (damage[].message_id). The database function
 * combat_attack_publish flips exactly these ids; this mirrors it for the tests and documents the link.
 * The save roll of a spell is a separate GM-only message that is not linked to the card on purpose.
 */
export function attackMessageIds(card: { attack_message_id: string | null; damage: unknown }): string[] {
  const ids: string[] = [];
  const add = (v: unknown) => {
    if (typeof v === 'string' && v && !ids.includes(v)) ids.push(v);
  };
  add(card.attack_message_id);
  if (Array.isArray(card.damage)) {
    for (const p of card.damage) {
      if (typeof p === 'object' && p !== null) add((p as Record<string, unknown>).message_id);
    }
  }
  return ids;
}
