import createMdx from '@next/mdx';
import { mdxOptions } from './mdx.config.mjs';

const withMdx = createMdx({ options: mdxOptions });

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
