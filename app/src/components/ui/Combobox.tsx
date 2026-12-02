'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  NOT_SET_LABEL,
  OTHER_LABEL,
  buildRows,
  firstActive,
  moveActive,
  withCurrent,
  type PickOption,
} from '@/lib/characterOptions';
import { Field } from './Field';
import { inputClasses, selectClasses } from './styles';

/**
 * A labelled pick list with search. Type to narrow a long list, arrows to move, Enter to choose,
 * Esc to close. The last row, "Other...", turns the control into a plain text box so any value
 * (homebrew) can be typed; "Choose from list" goes back. A value that is not in the list stays
 * selectable as "Current value", so opening an old sheet never changes or loses its text.
 */
export function Combobox({
  label,
  value,
  onChange,
  options,
  hint,
  error,
  maxLength,
  placeholder = 'Choose or search',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: PickOption[];
  hint?: string;
  error?: string | null;
  maxLength?: number;
  placeholder?: string;
}) {
  const [other, setOther] = useState(false);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(-1);
  const otherRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const optionId = (i: number) => `${listId}-o${i}`;

  const all = useMemo(() => withCurrent(options, value), [options, value]);
  const search = query ?? '';
  const { rows, hidden } = useMemo(() => buildRows(all, search, value.trim() !== ''), [all, search, value]);

  useEffect(() => {
    if (other) otherRef.current?.focus();
  }, [other]);

  const close = () => {
    setOpen(false);
    setQuery(null);
    setActive(-1);
  };

  const choose = (i: number) => {
    const row = rows[i];
    if (!row) return;
    if (row.kind === 'other') {
      close();
      setOther(true);
      return;
    }
    onChange(row.kind === 'empty' ? '' : row.option.value);
    close();
  };

  const rowLabel = (i: number) => {
    const row = rows[i];
    return row.kind === 'other' ? OTHER_LABEL : row.kind === 'empty' ? NOT_SET_LABEL : row.option.value;
  };

  return (
    <Field label={label} hint={hint} error={error}>
      {(p) =>
        other ? (
          <div className="flex flex-col gap-1">
            <input
              {...p}
              ref={otherRef}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              maxLength={maxLength}
              placeholder="Type your own value"
              autoComplete="off"
              className={inputClasses}
            />
            <button
              type="button"
              onClick={() => setOther(false)}
              className="min-h-11 self-start text-aux font-semibold text-teal underline underline-offset-2 hover:text-teal-hover md:min-h-9"
            >
              Choose from list
            </button>
          </div>
        ) : (
          <div
            className="relative"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) close();
            }}
          >
            <input
              {...p}
              role="combobox"
              aria-expanded={open}
              aria-controls={listId}
              aria-autocomplete="list"
              spellCheck={false}
              aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
              value={query ?? value}
              placeholder={placeholder}
              autoComplete="off"
              onClick={() => setOpen(true)}
              onChange={(e) => {
                const q = e.target.value;
                setQuery(q);
                setOpen(true);
                setActive(firstActive(buildRows(all, q, value.trim() !== '').rows, q));
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  if (!open) {
                    setOpen(true);
                    setActive(e.key === 'ArrowDown' ? 0 : rows.length - 1);
                  } else setActive(moveActive(active, rows.length, e.key));
                } else if ((e.key === 'Home' || e.key === 'End') && open) {
                  e.preventDefault();
                  setActive(moveActive(active, rows.length, e.key));
                } else if (e.key === 'Enter' && open) {
                  e.preventDefault();
                  if (active >= 0) choose(active);
                } else if (e.key === 'Escape' && open) {
                  e.preventDefault();
                  e.stopPropagation();
                  close();
                }
              }}
              className={selectClasses}
            />
            {open && (
              <ul
                id={listId}
                role="listbox"
                aria-label={label}
                className="absolute left-0 right-0 z-30 mt-1 max-h-72 overflow-y-auto rounded-md border border-line-strong bg-slate py-1 shadow-lg"
              >
                {rows.map((row, i) => (
                  <li
                    key={i}
                    id={optionId(i)}
                    role="option"
                    aria-selected={row.kind === 'option' ? row.option.value === value : row.kind === 'empty' ? value === '' : false}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => choose(i)}
                    onMouseMove={() => active !== i && setActive(i)}
                    className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3 py-1.5 text-body md:min-h-9 ${
                      i === active ? 'bg-slate-hover text-bone' : 'text-bone'
                    } ${row.kind === 'other' ? 'border-t border-line text-teal' : ''} ${row.kind === 'empty' ? 'text-mist' : ''}`}
                  >
                    <span className="min-w-0 break-words">{rowLabel(i)}</span>
                    {row.kind === 'option' && row.option.detail && (
                      <span className="shrink-0 text-aux text-mist">{row.option.detail}</span>
                    )}
                    {row.kind === 'option' && row.option.value === value && !row.option.detail && (
                      <span className="shrink-0 text-aux text-teal">Selected</span>
                    )}
                  </li>
                ))}
                {hidden > 0 && (
                  <li role="presentation" className="px-3 py-1.5 text-aux text-mist">
                    {hidden} more. Type to narrow the list.
                  </li>
                )}
              </ul>
            )}
          </div>
        )
      }
    </Field>
  );
}
