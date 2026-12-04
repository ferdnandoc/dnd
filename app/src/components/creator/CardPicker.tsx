'use client';

import { useId, useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { inputClasses } from '@/components/ui/styles';
import { filterOptions, type PickOption } from '@/lib/characterOptions';
import { buildCards, type CardFact, type PickCard } from '@/lib/creator/cards';

function Card({ card, selected, onSelect }: { card: PickCard; selected: boolean; onSelect: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <li
      className={`flex flex-col rounded border p-3 ${selected ? 'border-teal bg-slate' : 'border-line'}`}
      aria-label={card.value}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 break-words text-body font-semibold text-bone">{card.value}</h3>
        {card.badge && <span className="shrink-0 rounded border border-line px-2 py-0.5 text-aux text-mist">{card.badge}</span>}
      </div>
      {card.short && <p className="mt-2 text-aux text-mist">{card.short}</p>}
      {card.facts.length > 0 && (
        <dl className="mt-2 space-y-1 text-aux">
          {card.facts.map((f: CardFact) => (
            <div key={f.label} className="flex flex-wrap gap-x-2">
              <dt className="text-mist">{f.label}:</dt>
              <dd className="min-w-0 break-words text-bone">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {open && card.more && (
        <p id={id} className="mt-2 whitespace-pre-line text-aux text-bone">
          {card.more}
        </p>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
        <Button
          size="sm"
          variant={selected ? 'secondary' : 'primary'}
          aria-pressed={selected}
          aria-label={`${selected ? 'Selected' : 'Select'} ${card.value}`}
          onClick={() => onSelect(card.value)}
        >
          {selected ? 'Selected' : 'Select'}
        </Button>
        {card.more && (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={id}
            onClick={() => setOpen((o) => !o)}
            className="min-h-11 rounded px-2 text-aux text-teal underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
          >
            {open ? 'Show less' : 'Learn more'}
          </button>
        )}
      </div>
    </li>
  );
}

/**
 * A responsive grid of cards for the compendium choices of one pick step, with its own search box.
 * One column on a phone, up to three on a wide screen. Selecting a card picks its name, exactly as
 * choosing it in the list above does.
 */
export function CardPicker<R>({
  label,
  options,
  refs,
  facts,
  value,
  onSelect,
}: {
  label: string;
  options: PickOption[];
  refs: Record<string, R>;
  facts: (ref: R) => CardFact[];
  value: string;
  onSelect: (v: string) => void;
}) {
  const [query, setQuery] = useState('');
  const searchId = useId();
  const cards = useMemo(() => buildCards(filterOptions(options, query), refs, facts), [options, query, refs, facts]);
  if (options.length === 0) return null;
  return (
    <section aria-label={`${label} cards`} className="mt-4">
      <label htmlFor={searchId} className="mb-1 block text-aux font-semibold text-bone">
        Filter the cards
      </label>
      <input
        id={searchId}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={`Search ${label.toLowerCase()}`}
        className={`${inputClasses} max-w-xs`}
      />
      <p className="sr-only" role="status">
        {cards.length} shown
      </p>
      {cards.length === 0 ? (
        <p className="mt-3 text-aux text-mist">Nothing matches. Clear the filter, or choose Other in the list above to type your own.</p>
      ) : (
        <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {cards.map((c) => (
            <Card key={c.value} card={c} selected={c.value === value} onSelect={onSelect} />
          ))}
        </ul>
      )}
    </section>
  );
}
