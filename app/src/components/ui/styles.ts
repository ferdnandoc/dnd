/** Class recipes shared by the ui/ components (and usable on links styled as buttons). */

export type ButtonVariant = 'primary' | 'secondary' | 'danger';
export type ButtonSize = 'md' | 'sm';
export type NoticeTone = 'info' | 'success' | 'error';

const base =
  'inline-flex items-center justify-center gap-2 rounded-md text-aux font-semibold ' +
  'transition-colors disabled:cursor-not-allowed disabled:opacity-50';

// `sm` is for dense rows (the character sheet): 44 px on touch screens, tighter from md up.
const sizes: Record<ButtonSize, string> = {
  md: 'min-h-11 px-4 py-2',
  sm: 'min-h-11 px-3 py-1 md:min-h-9',
};

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-teal text-ink hover:bg-teal-hover disabled:hover:bg-teal',
  secondary: 'border border-line-strong bg-slate text-bone hover:bg-slate-hover disabled:hover:bg-slate',
  danger: 'bg-danger text-ink hover:bg-danger-hover disabled:hover:bg-danger',
};

export function buttonClasses(variant: ButtonVariant = 'primary', extra = '', size: ButtonSize = 'md'): string {
  return `${base} ${sizes[size]} ${variants[variant]} ${extra}`.trim();
}

const notices: Record<NoticeTone, string> = {
  info: 'border-line bg-slate text-bone',
  success: 'border-teal/50 bg-success-bg text-success-soft',
  error: 'border-danger/60 bg-danger-bg text-danger-soft',
};

export function noticeClasses(tone: NoticeTone): string {
  return `rounded-md border px-3 py-2 text-aux ${notices[tone]}`;
}

/** Text input / select / textarea. The border is 3:1 against the page so the field is findable. */
export const inputClasses =
  'block min-h-11 w-full min-w-0 rounded-md border border-line-strong bg-ink px-3 py-2 text-body text-bone ' +
  'placeholder:text-mist aria-[invalid=true]:border-danger';

/** Same as inputClasses plus the token chevron (see .select-chevron in globals.css). */
export const selectClasses = `${inputClasses} select-chevron`;

/** Dense input for tables and rows: 44 px high on touch screens. */
export const compactInputClasses =
  'min-h-11 rounded-md border border-line-strong bg-ink px-2 py-1 text-aux text-bone num md:min-h-9 ' +
  'aria-[invalid=true]:border-danger';

/** Same for a select in a dense row. */
export const compactSelectClasses = `${compactInputClasses} select-chevron`;

/** Native file picker styled with tokens; the button part keeps a 44 px target. */
export const fileInputClasses =
  'block h-12 w-full min-w-0 cursor-pointer text-aux text-mist file:mr-3 file:h-11 file:cursor-pointer file:align-middle ' +
  'file:rounded-md file:border file:border-line-strong file:bg-slate file:px-4 file:py-0 file:text-aux ' +
  'file:font-semibold file:text-bone hover:file:bg-slate-hover';

/** Checkbox row: label text next to a teal box, 44 px high. */
export const checkRowClasses = 'flex min-h-11 items-center gap-2 text-aux text-bone';
export const checkBoxClasses = 'h-5 w-5 shrink-0';
