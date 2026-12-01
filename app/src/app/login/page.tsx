import { GoogleLoginButton } from '@/components/GoogleLoginButton';
import { CopyEmailButton } from '@/components/CopyEmailButton';
import { INVITE_MESSAGES, isLoginErrorCode } from '@/lib/invites';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; email?: string }>;
}) {
  const { error, email } = await searchParams;
  const code = isLoginErrorCode(error) ? error : null;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-6">
      <div className="text-center">
        <h1 className="text-2xl font-semibold">D&D VTT</h1>
        <p className="mt-1 text-zinc-400">Sign in with the Google account the game master invited.</p>
      </div>
      {code && (
        <div role="alert" data-testid="login-error" className="max-w-sm rounded-md border border-red-900 bg-red-950/40 p-4 text-center text-sm text-red-200">
          <p>{INVITE_MESSAGES[code]}</p>
          {code === 'not-invited' && email && (
            <div className="mt-3 flex items-center justify-center gap-3">
              <span className="text-xs text-red-300">{email}</span>
              <CopyEmailButton email={email} />
            </div>
          )}
        </div>
      )}
      <GoogleLoginButton label={code ? 'Back to sign in' : 'Sign in with Google'} />
    </main>
  );
}
