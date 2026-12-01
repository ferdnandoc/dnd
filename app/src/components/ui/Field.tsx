import { useId } from 'react';

export type FieldControlProps = {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
};

/**
 * Visible label + optional hint + optional error, wired to the control by id and
 * aria-describedby. The control is rendered by `children` so any input, select or
 * textarea works: <Field label="Name">{(p) => <input {...p} className={inputClasses} />}</Field>
 */
export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  children: (props: FieldControlProps) => React.ReactNode;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ');

  return (
    <div className="w-full">
      <label htmlFor={id} className="mb-1 block text-aux font-semibold text-bone">
        {label}
      </label>
      {children({
        id,
        'aria-describedby': describedBy || undefined,
        'aria-invalid': error ? true : undefined,
      })}
      {hint && (
        <p id={hintId} className="mt-1 max-w-measure text-aux text-mist">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="mt-1 w-full text-aux text-danger-soft">
          {error}
        </p>
      )}
    </div>
  );
}
