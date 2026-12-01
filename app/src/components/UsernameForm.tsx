'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
  USERNAME_EXAMPLES,
  USERNAME_MAX,
  normalizeUsername,
  usernameErrorFromRpc,
  validateUsername,
} from '@/lib/username';

type Availability = 'idle' | 'checking' | 'available' | 'taken';

/**
 * Shared by /welcome (first entry, goes to `next` afterwards) and /profile (stays, shows
 * a success message). The server (choose_username) is the source of truth; the checks
 * here only give feedback while typing.
 */
export function UsernameForm({
  mode,
  currentName,
  next,
}: {
  mode: 'welcome' | 'profile';
  currentName: string;
  next?: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState(mode === 'profile' ? currentName : '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [availability, setAvailability] = useState<Availability>('idle');
  const [touched, setTouched] = useState(false);

  const result = validateUsername(value);
  const unchanged = mode === 'profile' && normalizeUsername(value) === currentName;
  const shownError = error ?? (touched && !result.ok ? result.message : null);

  // Live availability, debounced; only for locally valid names that are not the current one.
  const candidate = result.ok && !unchanged ? result.name : null;
  useEffect(() => {
    if (!candidate) {
      setAvailability('idle');
      return;
    }
    setAvailability('checking');
    let cancelled = false;
    const timer = setTimeout(async () => {
      const supabase = createClient();
      const { data, error: rpcError } = await supabase.rpc('is_username_available', { p_name: candidate });
      if (cancelled) return;
      if (rpcError) setAvailability('idle');
      else setAvailability(data ? 'available' : 'taken');
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [candidate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    setTouched(true);
    if (!result.ok || unchanged) return;

    setPending(true);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc('choose_username', { p_name: result.name });
    setPending(false);

    if (rpcError) {
      if (rpcError.message.includes('username_taken')) setAvailability('taken');
      setError(usernameErrorFromRpc(rpcError));
      return;
    }
    if (mode === 'welcome') {
      router.replace(next ?? '/campaigns');
      router.refresh();
      return;
    }
    setValue(result.name);
    setSaved(true);
    router.refresh();
  };

  const takenMessage = availability === 'taken' && !error ? 'That username is taken. Try another one, for example add a number.' : null;
  const problem = shownError ?? takenMessage;
  const submitLabel = mode === 'welcome' ? 'Choose username' : 'Update username';
  const disabled = pending || !result.ok || unchanged || availability === 'taken';

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-3" data-testid="username-form">
      <div>
        <label htmlFor="username" className="mb-1 block text-sm font-medium">
          Username
        </label>
        <input
          id="username"
          name="username"
          value={value}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          autoFocus={mode === 'welcome'}
          onChange={(e) => {
            setValue(e.target.value);
            setTouched(true);
            setError(null);
            setSaved(false);
          }}
          aria-invalid={problem ? true : undefined}
          aria-describedby="username-help username-status"
          className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm"
        />
        <div className="mt-1 flex items-start justify-between gap-3 text-xs">
          <p id="username-help" className="text-zinc-400">
            3 to 24 letters, numbers, spaces, hyphens or underscores. Examples: {USERNAME_EXAMPLES.join(', ')}.
          </p>
          <span data-testid="username-counter" className={normalizeUsername(value).length > USERNAME_MAX ? 'text-red-400' : 'text-zinc-400'}>
            {normalizeUsername(value).length}/{USERNAME_MAX}
          </span>
        </div>
      </div>

      <div id="username-status" aria-live="polite" className="min-h-5 text-sm">
        {problem && (
          <p role="alert" data-testid="username-error" className="text-red-400">
            {problem}
          </p>
        )}
        {!problem && availability === 'checking' && <p className="text-zinc-400">Checking availability...</p>}
        {!problem && availability === 'available' && (
          <p data-testid="username-available" className="text-emerald-400">
            Available
          </p>
        )}
        {saved && (
          <p data-testid="username-saved" className="text-emerald-400">
            Username updated
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={disabled}
        className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium hover:bg-indigo-500 disabled:opacity-50"
      >
        {pending ? 'Saving...' : submitLabel}
      </button>
    </form>
  );
}
