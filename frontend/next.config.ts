import type { NextConfig } from 'next';

/**
 * BACKEND_URL (server-side, read at build time on Vercel) enables the /api/auth proxy so the refresh
 * cookie is set on the frontend's own domain. Leave it empty locally: the browser calls localhost:3001.
 */
const backendUrl = (process.env.BACKEND_URL ?? '').replace(/\/+$/, '');

const nextConfig: NextConfig = {
  cacheComponents: true,
  async rewrites() {
    if (backendUrl === '') {
      return [];
    }
    return [{ source: '/api/auth/:path*', destination: `${backendUrl}/api/auth/:path*` }];
  },
};

export default nextConfig;
