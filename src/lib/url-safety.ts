// URL safety helpers — always validate untrusted URLs (external API payloads,
// crawler output, user input) before assigning to href/src/window.location.
// A javascript:/data: URL rendered as href executes in the current document,
// which `rel="noopener noreferrer"` does not neutralize (that only affects the
// window.opener relationship for new tabs, not URI scheme handling).

const HTTP_SCHEME_RE = /^https?:\/\//i;

/**
 * Returns the input unchanged if it is a syntactically-valid http(s) URL.
 * Returns null for anything else (empty, javascript:, data:, mailto:, path-only,
 * malformed). Callers should treat null as "no safe URL to render".
 */
export function safeHttpUrl(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (!HTTP_SCHEME_RE.test(trimmed)) return null;
  try {
    // URL parse also guards against control chars, embedded newlines, etc.
    const u = new URL(trimmed);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.toString();
  } catch {
    return null;
  }
}
