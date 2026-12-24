/** @type {import('next').NextConfig} */
const nextConfig = {
  // Security audit D7: no framing, no MIME sniffing, no full URL sent to other sites.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
        ],
      },
    ];
  },
  // Token art lives outside public/ and is read by the route at run time; make sure it ships with it.
  outputFileTracingIncludes: {
    '/monster-token/[slug]': ['./private/monster-tokens/**/*'],
    '/compendium-token/[category]/[slug]': ['./private/compendium-tokens/**/*'],
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
    ],
  },
};

export default nextConfig;
