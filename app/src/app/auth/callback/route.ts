import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { loginErrorFromCallback } from '@/lib/invites';

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);

  // Sign-up refused by the invite gate (or any provider error): back to the login page.
  const loginError = loginErrorFromCallback(searchParams);
  if (loginError) {
    return NextResponse.redirect(`${origin}/login?error=${loginError}`);
  }

  const code = searchParams.get('code');
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}/campaigns`);
    }
    return NextResponse.redirect(`${origin}/login?error=auth`);
  }

  return NextResponse.redirect(`${origin}/login`);
}
