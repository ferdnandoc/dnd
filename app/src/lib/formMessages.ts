/** Pure helpers for form copy: what went wrong and what to do, never a raw database message. */

export const MAP_IMAGE_MAX_BYTES = 20 * 1024 * 1024;
export const MAP_NAME_MAX = 80;

type FailureLike =
  | { code?: string | null; message?: string | null; statusCode?: string | number | null; status?: number | null }
  | null
  | undefined;

type FailureOptions = { online?: boolean };

/** Megabytes with at most one decimal ("20 MB", "4.3 MB"). */
export function formatMegabytes(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
}

/** Null when the file can be used as a map image, otherwise a message with the fix. */
export function validateMapImage(file: { name: string; type: string; size: number }): string | null {
  const isPng = file.type === 'image/png' || /\.png$/i.test(file.name);
  const isJpg = file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name);
  if (!isPng && !isJpg) return 'That file is not a PNG or JPG image. Choose a .png or .jpg file.';
  if (file.size === 0) return 'That file is empty. Choose another image.';
  if (file.size > MAP_IMAGE_MAX_BYTES) {
    return `That image is ${formatMegabytes(file.size)}. The limit is ${formatMegabytes(MAP_IMAGE_MAX_BYTES)}. Shrink it and choose it again.`;
  }
  return null;
}

/** "goblin_cave-v2.PNG" becomes "goblin cave v2": a usable map name taken from the file name. */
export function mapNameFromFile(filename: string): string {
  const base = filename.replace(/\.[A-Za-z0-9]{1,5}$/, '');
  return base.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAP_NAME_MAX);
}

/** The storage path keeps the file name readable but safe: no folders, no odd characters. */
export function safeFileName(filename: string): string {
  const cleaned = filename.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^[-.]+/, '');
  return cleaned === '' ? 'file' : cleaned.slice(-80);
}

function statusOf(err: FailureLike): string {
  if (!err) return '';
  return String(err.statusCode ?? err.status ?? '');
}

function isPermission(err: FailureLike): boolean {
  const message = err?.message ?? '';
  return err?.code === '42501' || /row-level security|not authorized|permission denied/i.test(message) || statusOf(err) === '403';
}

/**
 * One sentence on what failed and one on what to do. `action` is a verb phrase such as
 * "create the character". The raw error text is never shown: it is for developers.
 */
export function describeFailure(err: FailureLike, action: string, opts: FailureOptions = {}): string {
  if (opts.online === false) return `Could not ${action}. You seem to be offline. Check your connection and try again.`;
  const message = err?.message ?? '';
  const status = statusOf(err);
  if (status === '413' || /maximum allowed size|payload too large|too large/i.test(message)) {
    return `Could not ${action}. The file is too large. Shrink it and try again.`;
  }
  if (status === '415' || /mime type|not supported/i.test(message)) {
    return `Could not ${action}. That file type is not accepted.`;
  }
  if (isPermission(err)) {
    return `Could not ${action}. You do not have permission to do that. Reload the page, and if it keeps happening ask your game master.`;
  }
  if (err?.code === '23505') return `Could not ${action}. It already exists.`;
  if (err?.code === '23503') return `Could not ${action}. Something it points to was removed. Reload the page and try again.`;
  return `Could not ${action}. Try again, and if it keeps failing reload the page.`;
}

/** The same as describeFailure, reading navigator.onLine when it exists. */
export function describeFailureNow(err: FailureLike, action: string): string {
  const online = typeof navigator === 'undefined' ? true : navigator.onLine;
  return describeFailure(err, action, { online });
}

export type SaveButtonState = { label: string; disabled: boolean; busy: boolean };

/** What the Save button of the character sheet says: Save changes, Saving..., then Saved. */
export function saveButtonState(args: { dirty: boolean; pending: boolean; justSaved: boolean }): SaveButtonState {
  if (args.pending) return { label: 'Saving...', disabled: true, busy: true };
  if (args.dirty) return { label: 'Save changes', disabled: false, busy: false };
  return { label: args.justSaved ? 'Saved' : 'Save changes', disabled: true, busy: false };
}

/** Field-level checks of the sheet form, so each message sits next to its field. */
export function validateSheetBasics(form: { name: string; level: number }): { name: string | null; level: string | null } {
  return {
    name: form.name.trim() === '' ? 'Give the character a name.' : null,
    level: Number.isInteger(form.level) && form.level >= 1 && form.level <= 20 ? null : 'Level must be a whole number from 1 to 20.',
  };
}
