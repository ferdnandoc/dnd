import { Field } from '@/components/ui/Field';
import { compactInputClasses, inputClasses } from '@/components/ui/styles';
import { formatModifier } from '@/lib/dnd';
import { ADJUST_MAX, ADJUST_MIN, clampAdjust, type ComputedSheet } from '@/lib/sheet';
import type { SheetFormState } from './formState';
import { IntInput } from './IntInput';

export const smallInputClass = `${compactInputClasses} w-16 text-center`;

/** A titled group of the sheet form. The title is the region's accessible name. */
export function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-3 rounded-md border border-line bg-slate p-4">
      <div>
        <h2 className="text-section">{title}</h2>
        {hint && <p className="mt-0.5 max-w-measure text-aux text-mist">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

/** Visible-label text input. */
export function TextField({
  label,
  value,
  onChange,
  hint,
  error,
  placeholder,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  error?: string | null;
  placeholder?: string;
  maxLength?: number;
}) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(p) => (
        <input
          {...p}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          maxLength={maxLength}
          autoComplete="off"
          className={inputClasses}
        />
      )}
    </Field>
  );
}

export function NumField({
  label,
  value,
  min,
  max,
  onChange,
  hint,
  error,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
  hint?: string;
  error?: string | null;
}) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(p) => (
        <IntInput
          {...p}
          value={value}
          min={min}
          max={max}
          fallback={min}
          onCommit={(n) => onChange(n ?? min)}
          className={`${inputClasses} num`}
        />
      )}
    </Field>
  );
}

export function AdjustInput({
  label,
  value,
  onChange,
  className = smallInputClass,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  className?: string;
}) {
  return (
    <IntInput
      ariaLabel={label}
      value={value}
      min={ADJUST_MIN}
      max={ADJUST_MAX}
      fallback={0}
      onCommit={(n) => onChange(clampAdjust(n ?? 0))}
      className={className}
    />
  );
}

export function AdjustField({
  label,
  value,
  onChange,
  hint,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  hint?: string;
}) {
  return (
    <Field label={label} hint={hint}>
      {(p) => (
        <IntInput
          {...p}
          value={value}
          min={ADJUST_MIN}
          max={ADJUST_MAX}
          fallback={0}
          onCommit={(n) => onChange(clampAdjust(n ?? 0))}
          className={`${inputClasses} num`}
        />
      )}
    </Field>
  );
}

export const signed = formatModifier;

export type SectionProps = {
  form: SheetFormState;
  set: <K extends keyof SheetFormState>(key: K, value: SheetFormState[K]) => void;
  sheet: ComputedSheet;
};
