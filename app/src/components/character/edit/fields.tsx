import { formatModifier } from '@/lib/dnd';
import { ADJUST_MAX, ADJUST_MIN, clampAdjust, type ComputedSheet } from '@/lib/sheet';
import type { SheetFormState } from './formState';
import { IntInput } from './IntInput';

export const inputClass = 'w-full rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-sm';
export const labelClass = 'flex flex-col gap-1 text-xs text-zinc-400';
export const smallInputClass = 'w-16 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 text-center text-sm';

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-md border border-zinc-800 p-4">
      <h2 className="text-sm font-medium text-zinc-300">{title}</h2>
      {children}
    </section>
  );
}

export function NumField({
  label,
  value,
  min,
  max,
  onChange,
  hint,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
  hint?: string;
}) {
  return (
    <label className={labelClass}>
      {label}
      <IntInput value={value} min={min} max={max} fallback={min} onCommit={(n) => onChange(n ?? min)} className={inputClass} />
      {hint && <span className="text-zinc-400">{hint}</span>}
    </label>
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
    <label className={labelClass}>
      {label}
      <AdjustInput label={label} value={value} onChange={onChange} className={inputClass} />
      {hint && <span className="text-zinc-400">{hint}</span>}
    </label>
  );
}

export const signed = formatModifier;

export type SectionProps = {
  form: SheetFormState;
  set: <K extends keyof SheetFormState>(key: K, value: SheetFormState[K]) => void;
  sheet: ComputedSheet;
};
