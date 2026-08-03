/** @type {import('next').NextConfig} */
const config = {
  // Docker standalone output for production deploy
  output: 'standalone',

  // Session E (2026-08-03): TS baseline cleared 90 → 0 via Serialized<T> +
  // Decimal coerce. Strict enforcement ON — CI/CD build sẽ fail on any new
  // TS error. ESLint stays lenient (many cosmetic warnings pre-existing).
  typescript: {
    ignoreBuildErrors: false,
  },

  eslint: {
    ignoreDuringBuilds: true,
  },

  async headers() {
    return [
      {
        source: '/api/extension/:path*',
        headers: [
          { key: 'Access-Control-Allow-Origin', value: '*' },
          { key: 'Access-Control-Allow-Methods', value: 'POST, GET, OPTIONS' },
          { key: 'Access-Control-Allow-Headers', value: 'Authorization, Content-Type' },
        ],
      },
    ];
  },
};

export default config;
