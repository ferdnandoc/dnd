import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { safeNextPath } from '@/lib/safeNext';

const PUBLIC_PATHS = ['/login', '/auth/callback'];

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isPublicPath = PUBLIC_PATHS.some((path) => request.nextUrl.pathname.startsWith(path));

  if (!user && !isPublicPath) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    return NextResponse.redirect(loginUrl);
  }

  if (user && !isPublicPath) {
    // One round trip: invite status and whether the user already chose a username.
    let state: { invited?: boolean | null; username_set?: boolean | null } | null = null;
    const { data, error } = await supabase.rpc('session_state');
    if (!error && data) {
      state = data as { invited?: boolean | null; username_set?: boolean | null };
    } else {
      // session_state() missing (app deployed before the migration) or failing: keep the
      // invite gate working through the older function. username_set stays unknown, which
      // never redirects. Deploy order: migration first, app second; rollback: app first.
      const { data: invited } = await supabase.rpc('has_site_invite');
      state = { invited: typeof invited === 'boolean' ? invited : null, username_set: null };
    }
    const redirectKeepingCookies = (url: URL) => {
      const redirect = NextResponse.redirect(url);
      response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
      return redirect;
    };

    // Signed in but the invite was removed: end the session. Only an explicit `false`
    // counts, so a transient RPC error never signs anyone out (RLS still blocks the data).
    if (state?.invited === false) {
      await supabase.auth.signOut();
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = '/login';
      loginUrl.search = '?error=revoked';
      return redirectKeepingCookies(loginUrl);
    }

    // First entry: nothing else is reachable until a username is chosen. Same rule,
    // only an explicit `false` redirects (an RPC error must not trap anyone).
    const pathname = request.nextUrl.pathname;
    const onWelcome = pathname === '/welcome' || pathname.startsWith('/welcome/');
    if (state?.username_set === false && !onWelcome) {
      const welcomeUrl = request.nextUrl.clone();
      welcomeUrl.pathname = '/welcome';
      welcomeUrl.search = '';
      welcomeUrl.searchParams.set('next', safeNextPath(pathname + request.nextUrl.search));
      return redirectKeepingCookies(welcomeUrl);
    }
    // Already chose one: /welcome is no longer needed, go to the destination.
    if (state?.username_set === true && onWelcome) {
      const target = new URL(safeNextPath(request.nextUrl.searchParams.get('next')), request.url);
      return redirectKeepingCookies(target);
    }
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp3)$).*)'],
};
