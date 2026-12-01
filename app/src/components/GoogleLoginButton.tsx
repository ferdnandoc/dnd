'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Notice } from '@/components/ui/Notice';

export function GoogleLoginButton({ label }: { label: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/auth/callback` },
      });
      // On success the browser leaves for Google; keep the button busy until then.
      if (oauthError) throw oauthError;
    } catch {
      setPending(false);
      setError('Could not open Google. Check your connection and try again.');
    }
  };

  return (
    <div className="flex w-full max-w-sm flex-col items-stretch gap-3">
      <button
        onClick={handleGoogleLogin}
        disabled={pending}
        aria-busy={pending || undefined}
        className="inline-flex min-h-11 items-center justify-center rounded-md bg-bone px-5 py-2.5 font-semibold text-ink hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? 'Opening Google...' : label}
      </button>
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}
