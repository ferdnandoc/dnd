import { GoogleLoginButton } from '@/components/GoogleLoginButton';
import { Notice } from '@/components/ui/Notice';
import { LitGrid } from '@/components/brand/LitGrid';
import { INVITE_MESSAGES, isLoginErrorCode, loginButtonLabel } from '@/lib/invites';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const code = isLoginErrorCode(error) ? error : null;

  return (
    <main className="relative flex min-h-screen flex-col overflow-hidden bg-fog lg:flex-row lg:items-center">
      <LitGrid className="pointer-events-none mx-auto mb-2 h-80 w-full max-w-md shrink-0 sm:h-96 lg:absolute lg:inset-y-0 lg:right-0 lg:mb-0 lg:h-full lg:w-3/5 lg:max-w-none" />
      <div className="relative z-10 flex w-full max-w-sm flex-col gap-6 px-4 pb-10 sm:px-6 lg:ml-[8vw] lg:max-w-md lg:px-0 lg:pb-0">
        <div>
          <h1 className="text-display">D&D VTT</h1>
          <p className="mt-3 max-w-measure text-body text-mist">Sign in with the Google account the game master invited.</p>
        </div>
        {code && (
          <Notice tone="error" data-testid="login-error">
            {INVITE_MESSAGES[code]}
          </Notice>
        )}
        <GoogleLoginButton label={loginButtonLabel(code)} />
        <p className="text-aux text-mist">No invite yet? Send your Google email to your game master.</p>
      </div>
    </main>
  );
}
