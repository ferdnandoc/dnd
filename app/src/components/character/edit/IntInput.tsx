'use client';

import { useEffect, useRef, useState } from 'react';
import { parseIntDraft } from '@/lib/sheetForm';

// Integer text input with a local draft, so partial text such as "-" is never rewritten while
// typing. `fallback` is committed on blur when the draft is empty or a lone "-"; null means the
// field maps to null (Armor Class).
export function IntInput({
  value,
  min,
  max,
  fallback,
  onCommit,
  className,
  ariaLabel,
  id,
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
}: {
  value: number | null;
  min: number;
  max: number;
  fallback: number | null;
  onCommit: (n: number | null) => void;
  className?: string;
  ariaLabel?: string;
  id?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
}) {
  const [draft, setDraft] = useState(value === null ? '' : String(value));
  // Last value this input reported (or showed); a different `value` came from elsewhere.
  const known = useRef(value);

  useEffect(() => {
    if (value === known.current) return;
    known.current = value;
    setDraft(value === null ? '' : String(value));
  }, [value]);

  const commit = (n: number | null) => {
    known.current = n;
    onCommit(n);
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      id={id}
      aria-label={ariaLabel}
      aria-describedby={describedBy}
      aria-invalid={invalid}
      value={draft}
      // Select on focus so typing replaces the shown value (a leading "-" is only valid at the start).
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        const parsed = parseIntDraft(e.target.value, { min, max });
        if (!parsed) return;
        setDraft(parsed.draft);
        if (parsed.value !== null && parsed.value !== known.current) commit(parsed.value);
      }}
      onBlur={() => {
        const parsed = parseIntDraft(draft, { min, max });
        const next = parsed && parsed.value !== null ? parsed.value : fallback;
        if (next !== known.current) commit(next);
        setDraft(next === null ? '' : String(next));
      }}
      className={className}
    />
  );
}
