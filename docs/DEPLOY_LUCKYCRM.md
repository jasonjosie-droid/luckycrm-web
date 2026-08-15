# Deploy Lucky CRM → aff.luckycrm.net

## Kiến trúc DNS

```
luckycrm.net              → landing page (Caddy static)
www.luckycrm.net          → redirect apex
aff.luckycrm.net          → Lucky CRM app (Next.js Docker)
```

## Bước 1: Cloudflare DNS

```
Type  Name  Content         Proxy   TTL
A     @     <SERVER_IP>     DNS-only (grey)  Auto
A     aff   <SERVER_IP>     DNS-only (grey)  Auto
CNAME www   luckycrm.net    DNS-only (grey)  Auto
```

**Quan trọng**: Giữ **DNS-only (grey cloud)** trong lần đầu deploy để Caddy verify HTTP-01 challenge. Sau khi cert đã issued (~2 phút), có thể bật proxy (orange cloud) nếu muốn CDN + WAF.

Alternative: Cloudflare Origin CA + DNS-01 challenge (không cần expose 80/443 public).

## Bước 2: Server chuẩn bị

VPS tối thiểu:
- Ubuntu 22.04 / Debian 12
- 2 CPU, 4GB RAM (đủ chạy Next + Postgres + Caddy + cron sidecar)
- 40GB SSD
- Public IP với port 80 + 443 mở

```bash
# Install Docker + Compose
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER

# Clone repo
git clone <YOUR_REPO_URL> luckycrm
cd luckycrm
```

## Bước 3: Env production

```bash
cp .env.production.example .env
nano .env
```

Điền đủ:
```env
DOMAIN=aff.luckycrm.net
POSTGRES_DB=luckycrm
POSTGRES_USER=luckycrm
POSTGRES_PASSWORD=<openssl rand -base64 32>
JWT_SECRET=<openssl rand -base64 48>
AUTH_SECRET=<openssl rand -base64 48>
EXTENSION_DEVICE_TOKEN=<openssl rand -base64 32>
CRON_TOKEN=<openssl rand -base64 32>
# Giá trị phải khớp docker-compose.yml — lệch là đẻ tài khoản quản trị thừa (sự cố 29/07 · KT K1d).
SEED_ADMIN_EMAIL=owner@luckycrm.local
SEED_ADMIN_PASSWORD=<mật khẩu mạnh>
ANTHROPIC_API_KEY=sk-ant-...
GEMINI_API_KEY=...
TELEGRAM_BOT_TOKEN=...
TELEGRAM_DEFAULT_CHAT_ID=...
```

## Bước 4: Landing page (main domain)

```bash
mkdir -p landing
cat > landing/index.html <<'EOF'
<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <title>Lucky CRM — Google Ads Management</title>
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <style>
    body { font-family: -apple-system, sans-serif; margin: 0; }
    .hero { max-width: 800px; margin: 100px auto; padding: 0 20px; text-align: center; }
    .cta { display: inline-block; margin-top: 30px; padding: 14px 32px; background: #111; color: #fff; text-decoration: none; border-radius: 8px; }
  </style>
</head>
<body>
  <div class="hero">
    <h1>Lucky CRM</h1>
    <p>Google Ads CRM nội bộ — quản lý hàng nghìn CID trên nhiều Gmail antidetect.</p>
    <a class="cta" href="https://aff.luckycrm.net">Đăng nhập →</a>
  </div>
</body>
</html>
EOF
```

## Bước 5: Deploy

```bash
# Copy Caddyfile production
cp Caddyfile.production Caddyfile

# Update docker-compose.yml để mount landing folder
# Thêm dưới caddy service:
#   volumes:
#     - ./landing:/srv/landing:ro

# Start
docker compose up -d

# Xem log
docker compose logs -f caddy webapp
```

Caddy sẽ:
1. Xin Let's Encrypt cert cho `luckycrm.net`, `www.luckycrm.net`, `aff.luckycrm.net`
2. Auto renew mỗi 60 ngày
3. Serve HTTPS + redirect HTTP

## Bước 6: Extension config

Sau khi deploy xong, update extension:

Options page (`chrome-extension://...`):
- Endpoint base URL: `https://aff.luckycrm.net`
- Device token: `<EXTENSION_DEVICE_TOKEN từ .env>`
- Click **Cấp quyền** — grant origin `https://aff.luckycrm.net/*`
- Click **Test kết nối** — expect HTTP 200

Verify:
- Popup extension: Status "Đã kết nối"
- Bubble sync → CRM dashboard hiện data

## Compatibility checklist ext ↔ CRM

### Endpoints extension gọi
| Endpoint | Method | Auth | CRM route file |
|---|---|---|---|
| `/api/extension/sync/google-ads` | POST | Bearer device | `src/app/api/extension/sync/google-ads/route.ts` |
| `/api/extension/config` | GET | Bearer device | `src/app/api/extension/config/route.ts` |
| `/api/extension/stream?deviceId=X` | GET SSE | Bearer device | `src/app/api/extension/stream/route.ts` |
| `/api/extension/ack` | POST | Bearer device | `src/app/api/extension/ack/route.ts` |
| `/api/extension/register` | POST | Bearer device | (optional — nếu cần device auto-register) |

### Payload fields v0.4+ đã bổ sung vào CRM

**Prisma schema** (`GoogleAdsAccount`):
- ✅ `balanceAmount`, `totalSpendAmount`, `paymentMethodType`, `paymentMethodLast4`, `paymentStatus`, `currentThresholdAmount` (đã có sẵn)
- ✅ **MỚI**: `paymentThresholdAmount`, `nextPaymentDate`, `lastPaymentDate`, `lastPaymentAmount`, `lastPaymentType`, `paymentDeclinedAt`, `paymentWarning`, `currentMonthNetCost`, `overdueBalanceAmount`, `adsRunningStatus`, `campaignsClicks`, `campaignsImpressions`, `campaignsCtr`, `campaignsAvgCpc`, `campaignsCost`

**Cần chạy migration khi deploy**:
```bash
docker compose exec webapp npx prisma db push
```
Do các field mới đều nullable → **không mất data cũ**.

### Alert engine v0.4 compatibility

Alert rules đã support:
- `PAYMENT_DUE_SOON`: check `billingRemainingDays <= 5` (từ v1)
- `PAYMENT_ISSUE`: check `paymentStatus === 'PAYMENT_ISSUE'` (từ v1)

Rule mới có thể thêm (không blocker):
- `ADS_NOT_RUNNING`: check `adsRunningStatus === 'NOT_SERVING_PAYMENT_OVERDUE'`
- `PAYMENT_WARNING`: check `paymentWarning != null`

## Post-deploy

### Monitoring
- Uptime robot ping `https://aff.luckycrm.net/api/health` mỗi 60s
- Log tail: `docker compose logs -f caddy webapp cron backup`
- Backup: sidecar tự dump PG mỗi 24h vào `./backups/`

### Cloudflare features nên bật (sau khi cert stable)
- Proxy (orange cloud) → CDN + WAF
- Bot Fight Mode → chặn scraper
- Rate limit rule: `/api/extension/*` giới hạn 1000 req/5min per IP
- Page rule: cache landing page 4 hour
- Analytics tab → theo dõi traffic

### Domain future roadmap
- `*.luckycrm.net` — per-workspace subdomain (uncomment block cuối Caddyfile.production)
- `docs.luckycrm.net` — API documentation
- `status.luckycrm.net` — public status page

---

## 3 reference extensions — điểm học được (v0.4+)

### 1. cybercoms-ads-ext
- ✅ **Đã áp dụng**: URL `ocid=` là source of truth (đã fix trong detector)
- ✅ **Đã áp dụng**: Body innerText scan cho CID discovery
- ✅ **Đã áp dụng**: Selector map tập trung `selectors.js`
- 🔵 **Có thể bổ sung**: Sidepanel UI mode (Chrome Side Panel API) — thay vì popup, side panel persistent + richer UI. Chỉ hữu ích khi user cần view nhiều account cùng lúc

### 2. Ads Check by SMIT (Facebook)
- ✅ **Đã áp dụng**: Hook fetch + XHR ở MAIN world (`hook.js`)
- ✅ **Đã áp dụng**: Strip XSSI prefix `)]}'\n`
- ✅ **Đã áp dụng**: BroadcastChannel pattern → tôi dùng `postMessage` thay thế (đơn giản hơn)
- 🔵 **Có thể bổ sung**: iframe cho dashboard trong tab — nhưng khác use case

### 3. AdsMeta (Facebook)
- ✅ **Đã áp dụng**: Shadow DOM overlay với `z-index: 2147483647`
- ✅ **Đã áp dụng**: Fixed positioning + draggable bubble
- 🔵 **Có thể bổ sung**: `conflictGuard` phát hiện extension đối thủ inject cùng lúc — nếu deploy hàng loạt trên GPM có nhiều extension khác thì hữu ích

### RESOURCE T7 (đọc thêm)
`background.js` + `content-scripts` + `dashboard.html` + `vendor.js` = extension full-fledged khác. Structure giống cybercoms nhưng có dashboard riêng inject vào tab. Không có gì mới đáng học ngay cho v0.4.

**Kết luận**: Extension hiện tại đã có đủ patterns core. Các bổ sung (sidepanel, conflictGuard) là nice-to-have, không blocker cho production deploy.
