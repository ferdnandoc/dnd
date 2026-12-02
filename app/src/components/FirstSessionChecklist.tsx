'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AnchorButton } from '@/components/ui/AnchorButton';
import { buttonClasses } from '@/components/ui/styles';
import { dismissKey, type FirstSession, type Step } from '@/lib/firstSession';

function ActionLink({ step }: { step: Step }) {
  if (!step.action) return null;
  const { href, label } = step.action;
  return href.startsWith('#') ? (
    <AnchorButton href={href}>{label}</AnchorButton>
  ) : (
    <Link href={href} className={buttonClasses('primary')}>
      {label}
    </Link>
  );
}

function Dot({ step, isNext }: { step: Step; isNext: boolean }) {
  // Reveal is about the fog, which only the game master controls: ember. Everything else is teal.
  const reveal = step.id === 'reveal';
  if (step.done) {
    return (
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal text-ink" aria-hidden>
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2">
          <path d="M3 8.5l3.2 3L13 4.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    );
  }
  const ring = isNext ? (reveal ? 'border-ember text-ember' : 'border-teal text-teal') : 'border-line-strong text-mist';
  return (
    <span className={`num flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-aux font-semibold ${ring}`} aria-hidden>
      {step.number}
    </span>
  );
}

/**
 * Game master only. The one highlighted thing on the campaign page: the next pending step with
 * one button, the other steps as a compact rail. When map, sheets, tokens and reveal are done it
 * collapses to a single line that can be dismissed (remembered in this browser).
 */
export function FirstSessionChecklist({ campaignId, session }: { campaignId: string; session: FirstSession }) {
  const [dismissed, setDismissed] = useState(false);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    try {
      setDismissed(localStorage.getItem(dismissKey(campaignId)) === '1');
    } catch {
      // storage blocked: the rail simply stays visible
    }
    setChecked(true);
  }, [campaignId]);

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(dismissKey(campaignId), '1');
    } catch {
      // ignore: dismissal then lasts only for this page view
    }
  };

  if (session.ready) {
    if (!checked || dismissed) return null;
    return (
      <section
        aria-label="First session"
        className="mb-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 panel-bar px-4 py-3"
      >
        <p className="flex flex-wrap items-baseline gap-x-2 text-body">
          <span className="font-semibold">You are ready.</span>
          {session.openMap && (
            <Link href={session.openMap.href} className="font-semibold text-teal underline underline-offset-2 hover:text-teal-hover">
              {session.openMap.label}
            </Link>
          )}
        </p>
        <button
          type="button"
          onClick={dismiss}
          className="inline-flex min-h-11 items-center rounded-md px-2 text-aux text-mist hover:text-bone"
        >
          Dismiss
        </button>
      </section>
    );
  }

  const next = session.next;
  const done = session.steps.filter((s) => s.done).length;

  return (
    <section aria-labelledby="next-step-heading" className="mb-8 panel border-teal/40 p-5">
      {next ? (
        <div className="mb-5">
          <p id="next-step-heading" className="mb-1 text-aux text-mist">
            Next step
          </p>
          <h2 className="mb-1 text-section">{next.title}</h2>
          <p className={`mb-4 max-w-measure text-body ${next.id === 'reveal' ? 'text-ember' : 'text-mist'}`}>{next.help}</p>
          <div className="flex flex-wrap items-center gap-3">
            <ActionLink step={next} />
            {next.secondaryAction && (
              <Link href={next.secondaryAction.href} className={buttonClasses('secondary')}>
                {next.secondaryAction.label}
              </Link>
            )}
          </div>
        </div>
      ) : (
        <h2 id="next-step-heading" className="mb-5 text-section">
          First session
        </h2>
      )}
      <ol aria-label={`Steps, ${done} of ${session.steps.length} done`} className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
        {session.steps.map((step) => {
          const isNext = step.id === next?.id;
          return (
            <li key={step.id} className="flex min-h-8 items-center gap-2" aria-current={isNext ? 'step' : undefined}>
              <Dot step={step} isNext={isNext} />
              <span className={`min-w-0 text-aux ${step.done ? 'text-mist' : isNext ? 'font-semibold text-bone' : 'text-bone'}`}>
                {step.title}
                {step.optional && !step.done && <span className="text-mist"> (optional)</span>}
                {step.note && <span className="text-mist">{` - ${step.note}`}</span>}
                {step.done && <span className="sr-only"> (done)</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
