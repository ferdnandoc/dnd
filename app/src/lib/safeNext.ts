/** Validates a post-welcome destination: internal paths only, never an open redirect. */
const FALLBACK = '/campaigns';
const BLOCKED = ['/welcome', '/login', '/auth'];

export function safeNextPath(value: string | null | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return FALLBACK;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\\]/.test(value)) return FALLBACK;
  let url: URL;
  try {
    url = new URL(value, 'http://internal.invalid');
  } catch {
    return FALLBACK;
  }
  if (url.origin !== 'http://internal.invalid') return FALLBACK;
  if (BLOCKED.some((p) => url.pathname === p || url.pathname.startsWith(p + '/'))) return FALLBACK;
  // encoded control characters or backslashes in the path
  if (/%(?:0[0-9a-f]|1[0-9a-f]|7f|5c)/i.test(url.pathname)) return FALLBACK;
  // Validate the OUTPUT: dot segments can turn '/..//evil.com' into '//evil.com'.
  const out = url.pathname + url.search + url.hash;
  if (out.startsWith('//') || out.startsWith('/\\')) return FALLBACK;
  return out;
}
