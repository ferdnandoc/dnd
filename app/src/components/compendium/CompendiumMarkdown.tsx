'use client';

import { Fragment, type ReactElement, type ReactNode } from 'react';
import { parseMarkdownLite, type Inline } from '@/lib/compendium/markdownLite';

type LinkTarget = { kind: string | null; slug: string | null; label: string };

function renderInline(nodes: Inline[], onLink?: (l: LinkTarget) => void): ReactNode {
  return nodes.map((n, i) => {
    switch (n.t) {
      case 'text':
        return <Fragment key={i}>{n.v}</Fragment>;
      case 'strong':
        return <strong key={i}>{renderInline(n.c, onLink)}</strong>;
      case 'em':
        return <em key={i}>{renderInline(n.c, onLink)}</em>;
      case 'link': {
        const target = { kind: n.kind, slug: n.slug, label: n.label };
        if (!onLink) {
          return (
            <span key={i} className="underline decoration-dotted">
              {n.label}
            </span>
          );
        }
        return (
          <button
            key={i}
            type="button"
            onClick={() => onLink(target)}
            className="underline decoration-dotted hover:text-zinc-100"
          >
            {n.label}
          </button>
        );
      }
    }
  });
}

/**
 * Renders the safe Markdown subset as plain React elements. Text is always
 * inserted as text, so HTML typed by an author is shown, never executed.
 */
export function CompendiumMarkdown({
  source,
  onLink,
  bookLinks = false,
}: {
  source: string;
  onLink?: (l: LinkTarget) => void;
  /** Book only: also parse the scene, encounter and section links of an adventure package. */
  bookLinks?: boolean;
}): ReactElement {
  const blocks = parseMarkdownLite(source, { bookLinks });
  return (
    <div className="space-y-2 text-sm text-zinc-300">
      {blocks.map((b, i) => {
        switch (b.t) {
          case 'p':
            return <p key={i}>{renderInline(b.c, onLink)}</p>;
          case 'h':
            return b.level === 3 ? (
              <h3 key={i} className="mt-3 text-base font-semibold text-zinc-100">
                {renderInline(b.c, onLink)}
              </h3>
            ) : (
              <h4 key={i} className="mt-2 text-sm font-semibold text-zinc-100">
                {renderInline(b.c, onLink)}
              </h4>
            );
          case 'ul':
            return (
              <ul key={i} className="list-disc space-y-1 pl-5">
                {b.items.map((item, j) => (
                  <li key={j}>{renderInline(item, onLink)}</li>
                ))}
              </ul>
            );
          case 'ol':
            return (
              <ol key={i} className="list-decimal space-y-1 pl-5">
                {b.items.map((item, j) => (
                  <li key={j}>{renderInline(item, onLink)}</li>
                ))}
              </ol>
            );
          case 'table':
            return (
              <div key={i} className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr>
                      {b.head.map((cell, j) => (
                        <th key={j} className="border-b border-zinc-700 px-2 py-1 font-semibold text-zinc-100">
                          {renderInline(cell, onLink)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((row, r) => (
                      <tr key={r}>
                        {row.map((cell, j) => (
                          <td key={j} className="border-b border-zinc-800 px-2 py-1">
                            {renderInline(cell, onLink)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
        }
      })}
    </div>
  );
}
