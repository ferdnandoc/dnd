import { GoogleLoginButton } from '@/components/GoogleLoginButton';
import { Notice } from '@/components/ui/Notice';
import { INVITE_MESSAGES, isLoginErrorCode, loginButtonLabel } from '@/lib/invites';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const code = isLoginErrorCode(error) ? error : null;

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-4 py-10">
      <div>
        <h1 className="text-title">D&D VTT</h1>
        <p className="mt-2 text-body text-mist">Sign in with the Google account the game master invited.</p>
      </div>
      {code && (
        <Notice tone="error" data-testid="login-error">
          {INVITE_MESSAGES[code]}
        </Notice>
      )}
      <GoogleLoginButton label={loginButtonLabel(code)} />
      <p className="text-aux text-mist">No invite yet? Send your Google email to your game master.</p>
    </main>
  );
}
