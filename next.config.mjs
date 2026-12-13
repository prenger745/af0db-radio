/** @type {import('next').NextConfig} */

// CSP notes: the dashboard inlines a <style> block and Next injects inline
// bootstrap scripts, so script/style need 'unsafe-inline'. The PSK Reporter
// live stream connects to wss://mqtt.pskreporter.info:1886 from the browser.
// Globe textures are canvas/data based; the Natural Earth GeoJSON is
// self-hosted under /geo, so no third-party origins are required.
const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' wss://mqtt.pskreporter.info:1886",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const nextConfig = {
  transpilePackages: ['three', 'three-globe', 'react-globe.gl', 'globe.gl'],
  webpack: (config) => {
    config.module.rules.push({
      test: /\.mjs$/,
      include: /node_modules/,
      type: 'javascript/auto',
    });
    return config;
  },
  async headers() {
    return [
      {
        // Self-hosted Natural Earth data: content never changes in place.
        source: '/geo/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
        ],
      },
    ];
  },
};

export default nextConfig;
