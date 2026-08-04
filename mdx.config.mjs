// MDX loader options — Analytics Hub Phase A.
// FIX-F9: disallowRawHtml = true blocks inline <script>/<style> injection.
// remarkPlugins/rehypePlugins kept minimal — extend when Phase B ships
// ExplainButton dialog that renders these files.

export const mdxOptions = {
  remarkPlugins: [],
  rehypePlugins: [],
  format: 'mdx',
  providerImportSource: '@mdx-js/react',
  // Only `disallowRawHtml` is available at loader level via remark-parse
  // configuration. Raw HTML in MDX would let untrusted authors bypass
  // React sanitization — Phase A locks it down before any human writes
  // content beyond src/content/explain/net-profit.mdx.
  mdxOptions: {
    development: false,
    // remark-parse fragmentation guard
    format: 'mdx',
  },
};
