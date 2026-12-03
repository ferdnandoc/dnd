'use client';

import { useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/database.types';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { CompendiumMarkdown } from '@/components/compendium/CompendiumMarkdown';
import { readAloudToLog, type BookBlockRow } from '@/lib/adventures/book';
import { signBookImage } from '@/lib/adventures/bookQuery';

export type BookLink = { kind: string | null; slug: string | null; label: string };

type Sender = (body: string) => Promise<{ error: string | null }>;

/**
 * One block of a Book section. Text is always rendered through the safe Markdown subset (never as
 * HTML) and images through signed URLs of the private bucket. There is no "Show to players" here:
 * sharing with the table is a later phase.
 */
export function BookBlockView({
  block,
  supabase,
  assetPaths,
  onLink,
  onSend,
}: {
  block: BookBlockRow;
  supabase: SupabaseClient<Database>;
  assetPaths: Record<string, string>;
  onLink: (l: BookLink) => void;
  onSend: Sender;
}) {
  switch (block.type) {
    case 'markdown':
      return <CompendiumMarkdown source={block.md} onLink={onLink} bookLinks />;
    case 'read_aloud':
      return <ReadAloud md={block.md} onLink={onLink} onSend={onSend} />;
    case 'image':
      return <BookImage supabase={supabase} path={assetPaths[block.asset]} caption={block.caption} />;
    case 'handout':
      return (
        <div className="space-y-2 rounded-md border border-line-strong bg-slate p-3" data-testid="book-handout">
          <p className="text-aux text-mist">Handout (for the game master only)</p>
          <h3 className="text-body font-semibold text-bone">{block.title}</h3>
          {block.md && <CompendiumMarkdown source={block.md} onLink={onLink} bookLinks />}
          {block.asset && <BookImage supabase={supabase} path={assetPaths[block.asset]} caption={block.title} />}
        </div>
      );
  }
}

function ReadAloud({ md, onLink, onSend }: { md: string; onLink: (l: BookLink) => void; onSend: Sender }) {
  const [state, setState] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [sending, setSending] = useState(false);
  const stateRef = useRef<HTMLDivElement>(null);
  // A long passage pushes the answer below the fold of the side column: bring it into view.
  useEffect(() => {
    if (state) stateRef.current?.scrollIntoView({ block: 'nearest' });
  }, [state]);

  async function send() {
    const log = readAloudToLog(md);
    if (!log.ok) {
      setState({ tone: 'error', text: log.error });
      return;
    }
    setSending(true);
    const { error } = await onSend(log.body);
    setSending(false);
    setState(error ? { tone: 'error', text: error } : { tone: 'success', text: 'Sent to the table log.' });
  }

  return (
    <div className="space-y-2 rounded-md border-l-4 border-teal bg-slate p-3" data-testid="book-read-aloud">
      <p className="text-aux font-semibold uppercase tracking-wide text-teal">Read aloud</p>
      <div className="italic">
        <CompendiumMarkdown source={md} onLink={onLink} bookLinks />
      </div>
      <Button variant="secondary" size="sm" loading={sending} onClick={() => void send()} data-testid="book-send-log">
        Send to table log
      </Button>
      {state && (
        <div ref={stateRef}>
          <Notice tone={state.tone} data-testid="book-send-state">
            {state.text}
          </Notice>
        </div>
      )}
    </div>
  );
}

function BookImage({ supabase, path, caption }: { supabase: SupabaseClient<Database>; path: string | undefined; caption?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let cancelled = false;
    setUrl(null);
    setFailed(false);
    if (!path) {
      setFailed(true);
      return;
    }
    void signBookImage(supabase, path).then((u) => {
      if (cancelled) return;
      if (u) setUrl(u);
      else setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [supabase, path]);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (failed) return <Notice tone="info">This image could not be loaded.</Notice>;
  if (!url) return <p className="text-aux text-mist" role="status">Loading the image...</p>;

  return (
    <figure className="space-y-1" data-testid="book-image">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Enlarge: ${caption ?? 'image'}`}
        className="block w-full overflow-hidden rounded-md border border-line hover:border-line-strong"
      >
        {/* A signed URL of the private bucket: next/image would only proxy it. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={caption ?? 'Illustration from the Book'} className="max-h-48 w-full object-contain" onError={() => setFailed(true)} />
      </button>
      {caption && <figcaption className="text-aux text-mist">{caption}</figcaption>}
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={caption ?? 'Image'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/90 p-6"
          onClick={() => setOpen(false)}
        >
          <button
            ref={closeRef}
            type="button"
            onClick={() => setOpen(false)}
            className="absolute right-4 top-4 inline-flex min-h-11 items-center rounded-md border border-line-strong bg-slate px-4 text-aux font-semibold text-bone hover:bg-slate-hover"
          >
            Close
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={caption ?? 'Illustration from the Book'} className="max-h-full max-w-full object-contain" />
        </div>
      )}
    </figure>
  );
}
