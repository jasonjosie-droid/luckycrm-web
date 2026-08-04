import createMdx from '@next/mdx';

// MDX loader options inlined (was separate mdx.config.mjs — Phase A hotfix
// 2026-08-05: Next.js `output: 'standalone'` build did NOT copy the sibling
// .mjs file into the Docker image, causing ERR_MODULE_NOT_FOUND on container
// start and a restart loop. FIX-F9 (disallowRawHtml) is provided by MDX 3.x's
// default parser which rejects raw HTML unless a rehype plugin explicitly
// allows it — no extra config needed.
const withMdx = createMdx({
  options: {
    remarkPlugins: [],
    rehypePlugins: [],
  },
});

/** @type {import('next').NextConfig} */
const config = {
  output: 'standalone',

  pageExtensions: ['ts', 'tsx', 'js', 'jsx', 'md', 'mdx'],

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

export default withMdx(config);
