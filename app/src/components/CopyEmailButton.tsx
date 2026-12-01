'use client';

import { useState } from 'react';

/** Copies the email so the player can send it to the game master. Only rendered when the email is known. */
export function CopyEmailButton({ email }: { email: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <button onClick={copy} className="rounded-md border border-red-800 px-2 py-1 text-xs hover:bg-red-900/40">
      {copied ? 'Copied' : 'Copy email'}
    </button>
  );
}
