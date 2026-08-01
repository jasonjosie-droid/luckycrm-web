# P12 · Deploy Guide chi tiết

**Scope**: Apply P0-P11 crawler suite + Shell UI redesign (commit `04a4c6e` → `e5e1feb`) lên droplet `aff.luckycrm.net`.

**Estimated downtime**: ~2-3 phút (chỉ khi pm2 restart). Migration additive (chỉ CREATE TABLE mới, không đụng data cũ).

---

## ⚠️ Trước khi bắt đầu — snapshot backup

**Bắt buộc**: Backup Postgres trước khi migrate (rollback safety).

```bash
ssh droplet
cd /path/to/lucky-crm     # đổi path phù hợp

# Tạo snapshot DB timestamped
BACKUP_DIR=/root/backups
mkdir -p $BACKUP_DIR
BACKUP_FILE="$BACKUP_DIR/lkcrm_pre_p12_$(date +%Y%m%d_%H%M%S).sql.gz"
pg_dump -Fc -h localhost -U <db_user> -d <db_name> | gzip > "$BACKUP_FILE"
ls -lh "$BACKUP_FILE"     # verify file size >100KB
echo "Backup OK: $BACKUP_FILE"
```

Nếu step này fail → **DỪNG**, đừng migrate.

---

## Bước 1 · Set env vars mới

Ghi thêm vào `.env` của lucky-crm (KHÔNG xoá vars cũ):

```bash
nano .env       # hoặc vi .env
```

Thêm 3 dòng mới ở cuối file (nếu chưa có):

```env
# P7 Crawler Suite (2026-08-01)
CRON_TOKEN=<paste random 64-char string>
GEMINI_API_KEY=<Gemini API key production>
OPENAI_API_KEY=<OpenAI API key production, optional>
```

Cách generate `CRON_TOKEN` random:
```bash
openssl rand -hex 32     # → 64-char hex
```

**Verify** env đã được set:
```bash
grep -E "^(CRON_TOKEN|GEMINI_API_KEY|OPENAI_API_KEY)=" .env
# → cả 3 dòng phải hiện, không phải trống
```

---

## Bước 2 · Git pull code mới

```bash
git status               # phải clean (không có uncommitted local change)
git fetch origin
git log --oneline HEAD..origin/main    # xem các commit sắp pull
# → nên thấy: 0f76f24 → e39fd5e → e6c0233 → 9249b3e → f0cacdb → fde4eec →
#              f0589c2 → a86aa61 → cfc9298 → c4a1b7d → e13db48 → 0ae3261 →
#              04a4c6e → e5e1feb  (14 commit từ 2026-08-01)

git pull origin main
```

Nếu conflict → **STOP**, `git stash` local changes trước, rồi pull lại.

---

## Bước 3 · Install dependencies mới

3 dep mới đã add: `undici`, `xlsx-js-style`, `jszip`.

```bash
npm ci                   # clean install từ package-lock.json
# hoặc npm install nếu ci fail
```

**Verify**:
```bash
ls node_modules/undici node_modules/xlsx-js-style node_modules/jszip 2>&1 | grep -v "No such"
# → phải thấy 3 folder tồn tại
```

---

## Bước 4 · Apply Prisma migration

2 migration mới:
- `20260801160000_p7_crawler_foundation` (9 model)
- `20260801170000_p10_crawler_tokens` (1 model)

```bash
# Dry-run check trước (thấy exactly những gì sẽ chạy)
npx prisma migrate status
# → phải hiện "Following migration(s) have not yet been applied" với 2 tên trên

# Apply thật
npx prisma migrate deploy
# → phải hiện "The following migration(s) have been applied" với 2 tên
```

**Verify tables được tạo**:
```bash
psql -h localhost -U <db_user> -d <db_name> -c "\dt" | grep -E "AffiliateProgram|CrawlJob|CrawlSnapshot|AdCreative|ProxyPool|CrawlSchedule|TrafficSnapshot|DunsRecord|CampaignBatchJob|CrawlerToken"
# → phải liệt kê 10 table mới
```

**Regenerate Prisma Client** (nếu cần):
```bash
npx prisma generate
```

---

## Bước 5 · Build + Restart

```bash
# Build production Next.js
npm run build            # ~2-3 phút
# → nếu build fail: check error, thường là TS. Bám output.

# Restart pm2 (hoặc systemd tùy setup)
pm2 restart lucky-crm    # đợi ~10s
pm2 logs lucky-crm --lines 30    # verify khởi động OK, không có error stack
# → thấy "Ready in Nms" hoặc "started server on 0.0.0.0:3000"
```

Nếu dùng systemd:
```bash
sudo systemctl restart lucky-crm
sudo systemctl status lucky-crm
sudo journalctl -u lucky-crm -f    # tail log
```

---

## Bước 6 · Smoke test 5 bước

### 6.1 · Heartbeat cron endpoint
```bash
curl -H "Authorization: Bearer $CRON_TOKEN" https://aff.luckycrm.net/api/cron/heartbeat
# → {"ok":true,"ts":"2026-08-01T...","uptimeSec":10}
```
Nếu fail 500 → `CRON_TOKEN` chưa được server đọc → restart pm2 lại.
Nếu fail 401 → token trong curl không khớp với env.

### 6.2 · Login MASTERMIND check nav mới
Browser: mở `https://aff.luckycrm.net` → login Jason (MASTERMIND) →
- ✅ Thấy **top app bar 48px** với logo Lucky CRM + workspace switcher
- ✅ Thấy **rail 72px** bên trái với 8 icons xanh lá highlight active
- ✅ Thấy **drawer 260px** hiển thị sub-nav của section đang active
- ✅ Thấy **Admin section** với 14 item (Users, Permissions, Crawler tokens, Proxy pool, DB backups…) — **nếu KHÔNG thấy → BUG MASTERMIND gate chưa fix, báo về**
- ✅ Click rail icon → drawer swap sang section khác
- ✅ Nút menu ☰ trong app bar hoặc **Ctrl+B** → thu gọn/mở drawer

### 6.3 · Test crawler API (một cái nhỏ nhất)
Trong browser dev tools Console (khi đã login MASTERMIND), chạy:
```js
const es = new EventSource('/api/crawl/goaffpro?limit=5');
es.onmessage = (e) => console.log(JSON.parse(e.data));
```
→ Thấy stream: status → progress → program × 5 → done. Không có error 401/403.

Sau đó verify data trong DB:
```bash
psql -h localhost -U <db_user> -d <db_name> -c "SELECT platform, COUNT(*) FROM \"AffiliateProgram\" GROUP BY platform;"
# → thấy row "goaffpro | 5"
```

### 6.4 · Discovery Schedule UI
Browser → `/settings/discovery-schedule` →
- Thấy 4 platform × 3 cadence radio (manual/daily/weekly)
- Set 1 platform = daily, hour = 8 UTC → click Save
- Verify: `SELECT * FROM "CrawlSchedule";` → thấy row với platform + cadence='daily' + hourUtc=8

### 6.5 · Bulk Campaign Generator sanity check
Browser → `/campaigns/bulk-generator` →
- Thấy textarea input + config panel (loại/format/currency/model)
- Paste 1 domain test (vd `everbee.com`) → click "🚀 Generate"
- Trong ~30s thấy 1 xlsx generated + button "📦 Tải Zip" active
- Click download → xlsx file mở được bằng Excel/Google Sheets, đúng format Google Ads Editor

Nếu step 6.5 fail vì "no gemini key" → check `GEMINI_API_KEY` env đã set.

---

## Bước 7 · Setup cron cho auto-crawl + orphan cleanup

Edit crontab:
```bash
crontab -e
```

Thêm 2 dòng:
```cron
# LKCRM P7 Crawler Suite
*/5 * * * * curl -sf -H "Authorization: Bearer <PASTE CRON_TOKEN>" https://aff.luckycrm.net/api/cron/discovery > /tmp/cron-discovery.log 2>&1
0 3 * * 0 curl -sf -H "Authorization: Bearer <PASTE CRON_TOKEN>" https://aff.luckycrm.net/api/cron/orphan-cleanup > /tmp/cron-cleanup.log 2>&1
```

**Thay** `<PASTE CRON_TOKEN>` bằng giá trị thật (paste vào cron file trực tiếp — cron không đọc `.env`).

Verify cron chạy sau 5 phút:
```bash
tail -f /tmp/cron-discovery.log
# → sau 5min: {"ok":true,"ts":"...","triggered":[],"skipped":[...]}
```

---

## Bước 8 · UpPromote token (nếu cần crawl UpPromote)

Browser → `/settings/crawler-tokens` →
- Click Add token
- Platform: uppromote
- Token: paste Bearer token lấy từ F12 Network trên `marketplace.uppromote.com` (header `Authorization: Bearer eyJ...`)
- Label: "Session Jason 08/2026"
- Save → verify masked preview hiển thị `eyJa••••Xk8h` format

---

## 🔄 Rollback plan (nếu có bug critical)

### Rollback code
```bash
git log --oneline -20    # tìm commit trước P0 (7bc65cc — refactor theme)
git reset --hard 7bc65cc
npm ci
npm run build
pm2 restart lucky-crm
```

### Rollback migration
Prisma migrate deploy KHÔNG có `down`. Manual DROP TABLE:
```bash
psql -h localhost -U <db_user> -d <db_name>
```
```sql
DROP TABLE IF EXISTS "CrawlerToken" CASCADE;
DROP TABLE IF EXISTS "CampaignBatchJob" CASCADE;
DROP TABLE IF EXISTS "DunsRecord" CASCADE;
DROP TABLE IF EXISTS "TrafficSnapshot" CASCADE;
DROP TABLE IF EXISTS "CrawlSchedule" CASCADE;
DROP TABLE IF EXISTS "ProxyPool" CASCADE;
DROP TABLE IF EXISTS "AdCreative" CASCADE;
DROP TABLE IF EXISTS "CrawlSnapshot" CASCADE;
DROP TABLE IF EXISTS "CrawlJob" CASCADE;
DROP TABLE IF EXISTS "AffiliateProgram" CASCADE;

DELETE FROM "_prisma_migrations" WHERE migration_name IN (
  '20260801160000_p7_crawler_foundation',
  '20260801170000_p10_crawler_tokens'
);
```

### Full DB restore (last resort)
```bash
gunzip -c $BACKUP_FILE | pg_restore -h localhost -U <db_user> -d <db_name> --clean --if-exists
```

---

## 📞 Nếu gặp bug — dump gì cho tôi

Rule debug-scope-narrow-KISS (memory):
1. **1 bug, 1 scope hẹp** — đừng gộp nhiều bug cùng lúc
2. Dump:
   - Command bạn chạy + error output đầy đủ
   - Browser DevTools Console tab (nếu bug UI)
   - Browser DevTools Network tab request headers/response (nếu bug API)
   - `pm2 logs lucky-crm --lines 100` output (nếu bug server)
   - Screenshot nếu bug visual

**Tôi sẽ fix hẹp** — không refactor tràn lan.

---

## ✅ Checklist tóm tắt

- [ ] Bước 0 · Backup DB
- [ ] Bước 1 · Set 3 env vars (CRON_TOKEN + GEMINI + OPENAI)
- [ ] Bước 2 · git pull 14 commit
- [ ] Bước 3 · npm ci
- [ ] Bước 4 · prisma migrate deploy → 10 table mới
- [ ] Bước 5 · npm run build + pm2 restart
- [ ] Bước 6.1 · heartbeat 200 OK
- [ ] Bước 6.2 · Login MASTERMIND thấy nav mới + Admin group đầy đủ
- [ ] Bước 6.3 · Crawler API trả SSE + DB có data
- [ ] Bước 6.4 · Discovery Schedule UI save được
- [ ] Bước 6.5 · Bulk Campaign generate được xlsx
- [ ] Bước 7 · crontab 2 dòng
- [ ] Bước 8 · UpPromote token (nếu cần)

Nếu hết 12 dấu tick → **P12 SHIPPED**. Reply "P12 done" cho tôi update memory milestone.
