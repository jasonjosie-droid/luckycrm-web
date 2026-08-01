// Cron shared secret (P0.8) — approved 2026-08-01 by user.
// Conform tới convention hiện có: env `CRON_TOKEN` + header `Authorization: Bearer <token>`.
// (Sample: src/app/api/cron/rollup/route.ts)
// Dev mode: env chưa set + NODE_ENV !== production → skip check (return null) để không block local test.

export function checkCronToken(req: Request): Response | null {
  const expected = process.env.CRON_TOKEN;
  if (!expected) {
    if (process.env.NODE_ENV === 'production') {
      return new Response(JSON.stringify({ ok: false, error: 'CRON_TOKEN not configured on server' }), {
        status: 500, headers: { 'Content-Type': 'application/json' },
      });
    }
    return null;
  }
  const auth = req.headers.get('authorization') || '';
  if (auth !== `Bearer ${expected}`) {
    return new Response(JSON.stringify({ ok: false, error: 'unauthorized' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }
  return null;
}
