/** Pure helpers for the campaign list and invite flow (messages, invite text, clipboard). */

export const CREATE_CAMPAIGN_ERROR = 'Could not create the campaign. Try again.';

type PgLike = { code?: string | null } | null | undefined;

/** Maps a Postgres/PostgREST error from joining by code to a message that says what to do. */
export function joinErrorMessage(error: PgLike): string {
  switch (error?.code) {
    case '23505':
      return 'You are already in this campaign.';
    case '23503':
    case '22P02':
      return 'That code does not match any campaign. Check it with your game master.';
    case '42501':
      return 'Your Google email is not on the invite list. Ask your game master to add it.';
    default:
      return 'Could not join the campaign. Try again.';
  }
}

/** Ready-to-send message a game master can paste into any chat app. */
export function buildInviteMessage(args: { campaignName: string; siteUrl: string; code: string }): string {
  const { campaignName, siteUrl, code } = args;
  return [
    `You are invited to "${campaignName}" on our D&D table.`,
    '',
    `1. Open ${siteUrl} and sign in with Google (use the email I invited).`,
    '2. Choose a username.',
    `3. On the campaigns page, paste this code under "Join with a code": ${code}`,
  ].join('\n');
}

type ClipboardLike = { writeText?: (text: string) => Promise<void> } | undefined;
type LegacyCopy = (text: string) => boolean;

/**
 * Copies text. Tries the async clipboard first, then a legacy fallback (hidden textarea).
 * Returns false when both fail, so the UI can ask the person to copy by hand.
 */
export async function copyText(text: string, clipboard: ClipboardLike, legacy: LegacyCopy): Promise<boolean> {
  try {
    if (clipboard?.writeText) {
      await clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy path
  }
  try {
    return legacy(text);
  } catch {
    return false;
  }
}

/** Browser legacy copy through a temporary textarea (works on plain http and old browsers). */
export function legacyCopy(text: string): boolean {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  try {
    return document.execCommand('copy');
  } finally {
    document.body.removeChild(area);
  }
}
