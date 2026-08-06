import createMdx from '@next/mdx';

// MDX loader options INLINED here (không tách file `mdx.config.mjs` cạnh
// `next.config.mjs`). Lý do vẫn còn nguyên giá trị dù đã gỡ standalone:
// giữ options trong chính `next.config.mjs` là cách chắc chắn nhất, không phụ
// thuộc file sibling nào cả. FIX-F9 (disallowRawHtml) do MDX 3.x mặc định
// từ chối raw HTML nếu không có rehype plugin cho phép — không cần config thêm.
//
// GỠ `output: 'standalone'` ngày 2026-08-06:
//   - Dockerfile chạy `npx next start` (không dùng `.next/standalone/server.js`)
//     và copy đủ `.next` + `node_modules` + `package.json` + `next.config.mjs`.
//   - Combo `output:'standalone'` + `next start` không được Next hỗ trợ (log
//     container in ⚠ "next start does not work with output: standalone"),
//     bundle `.next/standalone/` sinh ra rồi bỏ không dùng.
//   - Bonus: xoá luôn lớp landmine "standalone không trace sibling .mjs" từng
//     làm sập prod ngày 2026-08-05 (memory feedback_nextjs_standalone_sibling_mjs).
const withMdx = createMdx({
  options: {
    remarkPlugins: [],
    rehypePlugins: [],
  },
});

/** @type {import('next').NextConfig} */
const config = {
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
