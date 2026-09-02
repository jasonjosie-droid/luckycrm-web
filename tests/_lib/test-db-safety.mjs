// SHARED · test-DB safety rail · K-DS-GUARD LÔ 0 · 0.a · MASTER B+ ruling.
//
// Any reset/seed/start path the render harness (or any future test that provisions a
// test database) drives MUST take its URL from `DATABASE_URL_TEST`, never from
// `DATABASE_URL`. This helper is the single gate that enforces the invariant.
//
// Reason (MASTER B+): `.env`'s `DATABASE_URL` points at `postgresql://…@localhost:5432/…`
// which today is dead on this host, but could one day be an SSH tunnel to the droplet.
// A `prisma db push --force-reset` against that would wipe production. The safety rail
// refuses to proceed unless:
//   (a) `DATABASE_URL_TEST` is set;
//   (b) it differs from `DATABASE_URL` (so a lazy copy-paste cannot smuggle prod in);
//   (c) its database name ends in `_test` (so an accidental point at `luckycrm` is
//       caught even when DATABASE_URL is also set to `luckycrm`).
//
// L-02: this is the single home. Do NOT copy the checks inline.

function extractDbName(url) {
  if (typeof url !== 'string' || url.length === 0) return null;
  // Strip protocol + credentials + host, take pathname before ? / #.
  const m = url.match(/:\/\/[^/]*\/([^?#]+)/);
  if (!m) return null;
  return m[1];
}

/**
 * Returns { ok: true, url } when DATABASE_URL_TEST is safe to reset/seed/start.
 * Returns { ok: false, reason } with a human-readable one-liner otherwise.
 * Never throws — caller decides whether to `process.exit(1)` or refuse a spawn.
 */
export function checkTestDatabaseUrl(env = process.env) {
  const url = env.DATABASE_URL_TEST;
  const prod = env.DATABASE_URL;
  if (!url || url.trim() === '') {
    return { ok: false, reason: 'DATABASE_URL_TEST is not set. Refuse to reset/seed/start — set it to a dedicated test DB URL whose db name ends in `_test`.' };
  }
  if (prod && url === prod) {
    return { ok: false, reason: 'DATABASE_URL_TEST equals DATABASE_URL. Refuse — a shared URL means reset would wipe production/dev.' };
  }
  const name = extractDbName(url);
  if (!name) {
    return { ok: false, reason: `DATABASE_URL_TEST does not parse to a database name: ${url}` };
  }
  if (!name.endsWith('_test')) {
    return { ok: false, reason: `DATABASE_URL_TEST database name must end in "_test" (got "${name}"). Refuse — the suffix is the last defence against pointing at the wrong DB.` };
  }
  return { ok: true, url };
}

/**
 * Enforcing wrapper. Prints the reason to stderr and exits process with code 2 when
 * the URL is not safe. Prints nothing when safe. Returns the safe URL string.
 */
export function assertSafeTestDatabaseUrl(env = process.env, tag = '[test-db-safety]') {
  const r = checkTestDatabaseUrl(env);
  if (!r.ok) {
    console.error(`${tag} REFUSE · ${r.reason}`);
    console.error(`${tag} required env: DATABASE_URL_TEST=postgresql://user:pw@host:port/<name>_test`);
    console.error(`${tag} provision: DATABASE_URL_TEST=postgresql://…/<name>_test node tests/_lib/test-db-reset.mjs`);
    process.exit(2);
  }
  return r.url;
}
