'use client';

import { useEffect, useRef, useState } from 'react';
import { copyText, legacyCopy } from '@/lib/campaignForms';
import { Button } from './Button';
import { Notice } from './Notice';
import { inputClasses, type ButtonVariant } from './styles';

const COPIED_MS = 2000;

/**
 * Copies `text` and shows "Copied" for 2 seconds. If the browser refuses (no clipboard
 * permission, plain http), it shows the text selected so it can be copied by hand.
 * `getText` lets the caller build the text on click (for example with window.location).
 */
export function CopyButton({
  text,
  getText,
  label,
  copiedLabel = 'Copied',
  variant = 'secondary',
  className = '',
}: {
  text?: string;
  getText?: () => string;
  label: string;
  copiedLabel?: string;
  variant?: ButtonVariant;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const manualRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  useEffect(() => {
    if (manual !== null) manualRef.current?.select();
  }, [manual]);

  const handleClick = async () => {
    const value = getText ? getText() : (text ?? '');
    const ok = await copyText(value, navigator.clipboard, legacyCopy);
    if (timer.current) clearTimeout(timer.current);
    if (ok) {
      setManual(null);
      setCopied(true);
      timer.current = setTimeout(() => setCopied(false), COPIED_MS);
    } else {
      setCopied(false);
      setManual(value);
    }
  };

  return (
    <div className={className}>
      <Button variant={variant} onClick={handleClick}>
        {copied ? copiedLabel : label}
      </Button>
      <span role="status" className="sr-only">
        {copied ? `${copiedLabel}.` : ''}
      </span>
      {manual !== null && (
        <Notice tone="error" className="mt-2">
          <p className="mb-2">Could not copy automatically. Select the text and copy it by hand.</p>
          {manual.includes('\n') ? (
            <textarea ref={manualRef} readOnly rows={8} value={manual} aria-label={label} onFocus={(e) => e.currentTarget.select()} className={inputClasses} />
          ) : (
            <input ref={manualRef} readOnly value={manual} aria-label={label} onFocus={(e) => e.currentTarget.select()} className={inputClasses} />
          )}
        </Notice>
      )}
    </div>
  );
}
