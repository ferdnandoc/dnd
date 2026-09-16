'use client';

import { createClient } from '@/lib/supabase/client';

export default function LoginPage() {
  const handleGoogleLogin = async () => {
    const supabase = createClient();
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-6">
      <div className="text-center">
        <h1 className="text-2xl font-semibold">D&D VTT</h1>
        <p className="mt-1 text-zinc-400">Sign in to access your campaigns.</p>
      </div>
      <button
        onClick={handleGoogleLogin}
        className="rounded-md bg-white px-5 py-2.5 font-medium text-zinc-900 hover:bg-zinc-200"
      >
        Sign in with Google
      </button>
    </main>
  );
}
