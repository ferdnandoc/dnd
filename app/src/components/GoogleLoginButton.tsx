'use client';

import { createClient } from '@/lib/supabase/client';

export function GoogleLoginButton({ label }: { label: string }) {
  const handleGoogleLogin = async () => {
    const supabase = createClient();
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
  };

  return (
    <button
      onClick={handleGoogleLogin}
      className="rounded-md bg-white px-5 py-2.5 font-medium text-zinc-900 hover:bg-zinc-200"
    >
      {label}
    </button>
  );
}
