# E2E tests

Playwright suite chạy trên `chromium-desktop` + `chromium-mobile` (iPhone 13 viewport). 7 spec file, 40+ test.

## Run locally

```powershell
# Từ lucky-crm/
npm install
npx playwright install chromium

# Prep test DB (isolated file khỏi dev DB)
$env:DATABASE_URL="file:./test.db"
npx prisma db push
npx prisma generate
npx prisma db seed  # tạo e2e-owner@luckycrm.local / e2e-lucky-123

# Build (Playwright config gọi npm run start)
npm run build

# Run all
npm run test:e2e

# Chỉ desktop
npx playwright test --project=chromium-desktop

# 1 file / 1 test
npx playwright test tests/e2e/auth.spec.ts
npx playwright test -g "successful login"

# Debug (paused, DevTools)
npx playwright test --debug

# Trace viewer (after failure)
npx playwright show-trace playwright-report/data/<trace>.zip
```

## Env

Tests dùng bộ env cố định (xem `playwright.config.ts` webServer.env):
- `JWT_SECRET`, `AUTH_SECRET`: dummy 32-char strings
- `EXTENSION_DEVICE_TOKEN`: `test-device-token`
- `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`: e2e-owner@… / e2e-lucky-123

Test DB file `test.db` isolated khỏi dev `dev.db` — không ảnh hưởng data local.

## CI

`.github/workflows/e2e.yml` chạy trên push/PR main:
1. Node 20 + npm cache
2. Prisma push + seed
3. `npm run build`
4. `npx playwright install --with-deps chromium`
5. `npx playwright test`
6. Upload HTML report artifact 7-day retention

## Specs

| File | Coverage |
|---|---|
| `auth.spec.ts` | Login page render, invalid creds, redirect, logout, protected routes, lockout (429 sau 6 fail) |
| `dashboard.spec.ts` | Widget grid, editor mode ↑↓✕, sidebar nav, theme toggle persist, mobile hamburger |
| `search.spec.ts` | Ctrl+K palette, empty state Recent, typing trigger + facets, /search URL-driven, API v2 rank |
| `public-api.spec.ts` | 401 no key, 401 bogus key, valid key /v1/health + /v1/accounts, revoke → 401, scope enforce 403 |
| `extension.spec.ts` | Sync + stream + ack device-token auth, admin /devices renders |
| `alerts-anomaly.spec.ts` | Alerts page, /anomalies 2 tabs, POST /api/anomaly-scan works, /notifications, SSE stream auth |
| `security-2fa.spec.ts` | /security renders, setup 2FA generates QR, /api/2fa/setup 401 anon |
| `webhooks-reports.spec.ts` | Local http-echo server nhận webhook test, verify HMAC signature format, /reports page |

## Fixtures

`fixtures.ts` extends `test` với `loggedInPage` — auto login as owner trước mỗi test. Helper `createApiKey(page, name)` cho API scope test.

## Notes

- **Sequential mode** (`workers: 1, fullyParallel: false`) — tránh race trên shared test DB.
- **Retries: 2 in CI, 0 locally** — flake tolerance khi CI slow.
- **Trace + video: retain-on-failure** — debug flake mà không explode disk trên happy path.
- Nếu 2FA test skip → nghĩa là 2FA đã bật từ run trước. Delete `test.db` để reset.
