import type { createClient } from '@/lib/supabase/client';
import type { TokenKind, TokenRow } from '@/lib/types';
import { CREATURE_SIZES, tokenCellsForSize, type CreatureSize } from '@/lib/compendium';

type Supabase = ReturnType<typeof createClient>;
export type ActionResult = { error: string | null };

export const TOKEN_ERRORS = {
  lock: 'Could not change the lock. Try again.',
  visibility: 'Could not change who sees the token. Try again.',
  save: 'Could not save the token. Try again.',
  add: 'Could not add the token. Try again.',
  delete: 'Could not delete the token.',
  upload: 'Could not upload the image. Check the file and try again.',
} as const;

export async function setTokenLocked(supabase: Supabase, id: string, locked: boolean): Promise<ActionResult> {
  const { error } = await supabase.from('tokens').update({ locked }).eq('id', id);
  return { error: error ? TOKEN_ERRORS.lock : null };
}

export async function setTokenVisibility(supabase: Supabase, id: string, visible: boolean): Promise<ActionResult> {
  const { error } = await supabase.from('tokens').update({ visible_to_players: visible }).eq('id', id);
  return { error: error ? TOKEN_ERRORS.visibility : null };
}

export type TokenDetails = { label: string; color: string; creature_size: CreatureSize; owner_user_id: string | null };

/** The creature size of a token; older tokens without one are matched from their cell size. */
export function creatureSizeOf(token: Pick<TokenRow, 'creature_size' | 'size_cells'>): CreatureSize {
  if (token.creature_size && CREATURE_SIZES.includes(token.creature_size as CreatureSize)) {
    return token.creature_size as CreatureSize;
  }
  return CREATURE_SIZES.find((s) => tokenCellsForSize(s) === token.size_cells) ?? 'medium';
}

/** Validates the edit form; returns the cleaned details or a message that says what to fix. */
export function checkTokenDetails(
  input: { label: string; color: string; creature_size: string; owner_user_id: string },
  kind: TokenKind,
): { ok: true; details: TokenDetails } | { ok: false; error: string } {
  const label = input.label.trim();
  if (!label) return { ok: false, error: 'Give the token a name.' };
  if (label.length > 60) return { ok: false, error: 'Keep the name under 60 characters.' };
  if (!/^#[0-9a-fA-F]{6}$/.test(input.color)) return { ok: false, error: 'Pick a color.' };
  if (!CREATURE_SIZES.includes(input.creature_size as CreatureSize)) return { ok: false, error: 'Pick a size.' };
  return {
    ok: true,
    details: {
      label,
      color: input.color,
      creature_size: input.creature_size as CreatureSize,
      owner_user_id: kind === 'player' && input.owner_user_id ? input.owner_user_id : null,
    },
  };
}

/** Returns the updated row so the board can show it before the realtime echo arrives. */
export async function updateTokenDetails(
  supabase: Supabase,
  id: string,
  details: TokenDetails,
): Promise<{ error: string | null; token: TokenRow | null }> {
  const { data, error } = await supabase.from('tokens').update(details).eq('id', id).select('*').single();
  if (error || !data) return { error: TOKEN_ERRORS.save, token: null };
  return { error: null, token: data as unknown as TokenRow };
}

export async function deleteTokenRow(supabase: Supabase, id: string): Promise<ActionResult> {
  // select() so a row blocked by RLS (0 rows, no error) is detected.
  const { data, error } = await supabase.from('tokens').delete().eq('id', id).select('id');
  return { error: error || !data || data.length === 0 ? TOKEN_ERRORS.delete : null };
}
