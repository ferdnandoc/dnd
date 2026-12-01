/** Class recipes shared by the ui/ components (and usable on links styled as buttons). */

export type ButtonVariant = 'primary' | 'secondary' | 'danger';
export type NoticeTone = 'info' | 'success' | 'error';

const base =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 py-2 text-aux font-semibold ' +
  'transition-colors disabled:cursor-not-allowed disabled:opacity-50';

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-teal text-ink hover:bg-teal-hover disabled:hover:bg-teal',
  secondary: 'border border-line-strong bg-slate text-bone hover:bg-slate-hover disabled:hover:bg-slate',
  danger: 'bg-danger text-ink hover:bg-danger-hover disabled:hover:bg-danger',
};

export function buttonClasses(variant: ButtonVariant = 'primary', extra = ''): string {
  return `${base} ${variants[variant]} ${extra}`.trim();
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
  'block w-full min-w-0 rounded-md border border-line-strong bg-ink px-3 py-2 text-body text-bone ' +
  'placeholder:text-mist aria-[invalid=true]:border-danger';
