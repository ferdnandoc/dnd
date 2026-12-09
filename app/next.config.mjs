/** @type {import('next').NextConfig} */
const nextConfig = {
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
