import type { ReactNode } from 'react';

/** A large selectable card: illustration, name and one line. Works as a radio in a group. */
export function OptionCard({
  selected,
  onSelect,
  art,
  title,
  text,
}: {
  selected: boolean;
  onSelect: () => void;
  art: ReactNode;
  title: string;
  text?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`flex min-h-11 w-full items-center gap-3 rounded border p-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal ${
        selected ? 'border-teal bg-slate' : 'border-line bg-ink hover:border-line-strong'
      }`}
    >
      <span className="shrink-0">{art}</span>
      <span className="min-w-0">
        <span className="block text-body font-semibold text-bone">{title}</span>
        {text && <span className="block text-aux text-mist">{text}</span>}
      </span>
    </button>
  );
}
