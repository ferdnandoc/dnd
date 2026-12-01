'use client';

import { useState } from 'react';
import { Field } from '@/components/ui/Field';
import { inputClasses } from '@/components/ui/styles';
import { SENSE_KEYS, SENSE_LABEL, isValidSenseValue, type SenseKey } from '@/lib/senses';
import { IntInput } from './IntInput';
import type { SectionProps } from './fields';

const RANGE_ERROR = 'Senses must be between 0 and 1000 ft.';
// The input accepts more digits than the limit on purpose: a value over 1000 shows the error
// instead of being clamped silently, and nothing is saved until the number is valid.
const INPUT_MAX = 99999;

export function SensesSection({ form, set }: Pick<SectionProps, 'form' | 'set'>) {
  const [invalid, setInvalid] = useState<Partial<Record<SenseKey, true>>>({});

  const commit = (key: SenseKey, n: number | null) => {
    const value = n ?? 0;
    if (!isValidSenseValue(value)) {
      setInvalid((s) => ({ ...s, [key]: true }));
      return;
    }
    setInvalid((s) => {
      if (!s[key]) return s;
      const { [key]: _removed, ...rest } = s;
      return rest;
    });
    set('senses', { ...form.senses, [key]: value });
  };

  return (
    <section aria-labelledby="senses-title" className="flex flex-col gap-3 rounded-md border border-line bg-slate p-4">
      <h2 id="senses-title" className="text-section">
        Senses
      </h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {SENSE_KEYS.map((key) => (
          <Field key={key} label={`${SENSE_LABEL[key]} (ft)`} error={invalid[key] ? RANGE_ERROR : null}>
            {(p) => (
              <IntInput
                {...p}
                value={form.senses[key]}
                min={0}
                max={INPUT_MAX}
                fallback={0}
                onCommit={(n) => commit(key, n)}
                className={`${inputClasses} num`}
              />
            )}
          </Field>
        ))}
      </div>
      <p className="max-w-measure text-aux text-mist">
        Final values. Use the largest range from species, class, feats, spells and items.
      </p>
    </section>
  );
}
