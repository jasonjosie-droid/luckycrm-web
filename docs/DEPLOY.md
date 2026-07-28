# Lucky CRM — Production Deployment Guide

Hướng dẫn deploy Lucky CRM lên VPS riêng với HTTPS, Postgres, backup tự động.

⏱ **Tổng thời gian:** ~30 phút (chưa tính chờ DNS propagate).

---

## Phần A — Chuẩn bị

### A1. VPS yêu cầu
- Linux x86_64 (Ubuntu 22.04 / Debian 12 / Rocky 9 đều ổn)
- RAM ≥ 2 GB (4 GB nếu chạy AI insight nhiều)
- Disk ≥ 20 GB
- Docker ≥ 24.0 + Docker Compose plugin
- Port 80 + 443 mở ra Internet

Cài Docker nhanh:
```sh
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
exit  # logout/login lại để áp dụng group
```

### A2. Domain
1. Trỏ A record của subdomain (vd `crm.example.com`) về IP của VPS.
2. Verify: `dig +short crm.example.com` phải trả IP đúng.
3. Caddy sẽ tự xin Let's Encrypt cert khi khởi động — không cần `certbot`.

### A3. Sửa schema sang Postgres
```sh
cd "/srv/lucky-crm/lucky-crm/prisma"
# Sửa provider trong schema.prisma:
sed -i 's/provider = "sqlite"/provider = "postgresql"/' schema.prisma
```

---

## Phần B — Cài đặt

### B1. Clone / copy project lên VPS

```sh
sudo mkdir -p /srv/lucky-crm
sudo chown $USER /srv/lucky-crm
cd /srv/lucky-crm
# Cách 1: clone từ Git (nếu đã push)
git clone <repo-url> .
# Cách 2: scp từ máy dev
# Trên máy local: scp -r "K:\CBC\CODE\LuckyCRM and LuckyPlayer\*" user@vps:/srv/lucky-crm/
```

Cấu trúc:
```
/srv/lucky-crm/
├── docker-compose.yml
├── Caddyfile
├── .env.production.example
├── lucky-crm/         # webapp source
├── lucky-player-ext/  # extension (không deploy lên VPS, chỉ tham khảo)
└── scripts/
```

### B2. Tạo `.env`

```sh
cd /srv/lucky-crm
cp .env.production.example .env

# Sinh 3 secret mạnh
echo "POSTGRES_PASSWORD=$(openssl rand -base64 32 | tr -d /=+)" >> .env
echo "JWT_SECRET=$(openssl rand -base64 48 | tr -d /=+)" >> .env
echo "EXTENSION_DEVICE_TOKEN=lp-prod-$(openssl rand -hex 16)" >> .env
echo "SEED_ADMIN_PASSWORD=$(openssl rand -base64 16 | tr -d /=+)" >> .env

# Sửa .env — đặt DOMAIN + email seed
nano .env
```

**Lưu ý quan trọng trong `.env`:**
- `DOMAIN` = subdomain bạn vừa trỏ DNS (vd `crm.example.com`). Để `localhost` nếu chưa có DNS — Caddy ký self-signed.
- `SEED_ADMIN_PASSWORD` chỉ dùng lần đầu — đổi qua UI ngay sau khi đăng nhập.
- Lưu file `.env` an toàn — KHÔNG commit lên Git.

### B3. Build + khởi động

```sh
docker compose up -d --build
```

Lần đầu Docker sẽ:
1. Pull image `postgres:16`, `caddy:2`, `node:20`.
2. Build Next.js (~3-5 phút).
3. Webapp tự chạy `prisma db push` + seed owner.
4. Caddy xin Let's Encrypt cert nếu DOMAIN là FQDN có DNS.

Theo dõi:
```sh
docker compose logs -f
```

**Kỳ vọng kết thúc:**
- `lucky-crm-db` log: `database system is ready to accept connections`
- `lucky-crm-app` log: `→ Starting Next.js…` → `Ready in Xs`
- `lucky-crm-caddy` log: `certificate obtained successfully` (nếu DOMAIN có DNS)

### B4. Verify

```sh
# Healthcheck endpoint
curl -k https://${DOMAIN}/api/health | jq

# Kỳ vọng:
# {
#   "ok": true,
#   "db": { "ok": true, "latencyMs": 2 },
#   "providers": { "anthropic": true, ... }
# }
```

Mở browser → `https://crm.example.com` → login bằng `owner@luckycrm.local` + `SEED_ADMIN_PASSWORD` đã sinh.

**Đổi mật khẩu owner ngay** qua `/users` → click owner → set password mới.

---

## Phần C — Migrate dữ liệu từ SQLite (nếu đã chạy dev local)

Nếu bạn đã chạy local với SQLite trước, copy data sang Postgres mới:

```sh
# 1. Copy dev.db lên VPS
scp lucky-crm/prisma/dev.db user@vps:/srv/lucky-crm/lucky-crm/prisma/

# 2. Chạy migration script trong webapp container
docker compose exec webapp sh -c '
  cd /app &&
  npm install sqlite sqlite3 --no-save &&
  SQLITE_PATH=./prisma/dev.db node scripts/migrate-sqlite-to-postgres.mjs
'
```

Script idempotent: skip bảng đã có data ở Postgres.

---

## Phần D — Cấu hình Lucky Player extension

Trên mỗi GPM Login profile:
1. Mở extension Options.
2. Endpoint: `https://crm.example.com` (đúng URL production).
3. Device token: dán `EXTENSION_DEVICE_TOKEN` từ `.env`.
4. Test ping → OK.

Cho nhiều profile cùng lúc, deploy `EXTENSION_DEVICE_TOKEN` qua `chrome.storage.managed` policy của GPM (xem doc GPM).

---

## Phần E — Backup / restore

### E1. Backup tự động
Service `backup` trong docker-compose chạy `pg_dump` mỗi `BACKUP_INTERVAL_HOURS` (default 24h), retention `BACKUP_RETENTION_DAYS` (default 7 ngày). File ở `./backups/lucky-crm-YYYYMMDD_HHMMSS.sql.gz`.

### E2. Backup ngay (manual)
```sh
./scripts/backup-now.sh
```

### E3. Restore
```sh
./scripts/restore.sh backups/lucky-crm-20260628_120000.sql.gz
```
⚠️ Restore **ghi đè toàn bộ DB hiện tại** — confirm 2 lần.

### E4. Off-site backup
Khuyến nghị: rsync `./backups/` lên S3 / B2 / rsync.net định kỳ:
```sh
# Crontab:
0 3 * * * cd /srv/lucky-crm && aws s3 sync ./backups s3://my-bucket/lucky-crm-backups/
```

---

## Phần F — Vận hành

### F1. Cập nhật code
```sh
cd /srv/lucky-crm
git pull
docker compose up -d --build webapp
# Prisma sẽ tự push schema mới khi container start
```

### F2. Xem logs
```sh
docker compose logs -f webapp        # Next.js logs
docker compose logs -f db            # Postgres logs
docker compose logs -f caddy         # HTTPS access logs
docker compose logs --tail=100 backup  # Backup loop status
```

### F3. Restart
```sh
docker compose restart webapp       # restart 1 service
docker compose restart              # restart all
docker compose down && docker compose up -d  # full cycle
```

### F4. Healthcheck monitor
Cài UptimeRobot / Healthchecks.io trỏ về `https://crm.example.com/api/health` interval 1 phút. Endpoint trả 200 khi DB OK, 503 khi DB down.

### F5. Rate limit
Middleware giới hạn `/api/extension/*`:
- `/sync/*`: 600 req / 5 phút / IP
- Others: 1200 req / 5 phút / IP

Quá → 429 với header `X-RateLimit-*` + body `{resetInSec}`. Extension auto retry exponential backoff.

---

## Phần G — Bảo mật prod

- [ ] Đổi `SEED_ADMIN_PASSWORD` qua UI ngay sau lần đăng nhập đầu
- [ ] Rotate `JWT_SECRET` và `EXTENSION_DEVICE_TOKEN` định kỳ 90 ngày
- [ ] Backup `.env` riêng (vd 1Password / Bitwarden) — file này KHÔNG commit Git
- [ ] Firewall VPS: chỉ mở 22, 80, 443. Block trực tiếp 5432 (Postgres) ra ngoài
- [ ] Disable SSH password auth, dùng key
- [ ] `fail2ban` cho SSH + nginx/caddy logs
- [ ] Cài `unattended-upgrades` cho security patch tự động
- [ ] Telegram / Anthropic key chỉ có quyền tối thiểu cần thiết

---

## Phần H — Khi gặp lỗi

### H1. Caddy không xin được cert
- Verify DNS: `dig +short ${DOMAIN}` trả IP đúng.
- Verify port 80 + 443 mở: `nc -zv ${DOMAIN} 80` từ máy khác.
- Logs Caddy: `docker compose logs caddy | grep -i 'error\|cert'`.
- Tạm switch sang HTTP-only test: sửa `Caddyfile` thêm `:80 { reverse_proxy webapp:3000 }`.

### H2. Webapp 500
- `docker compose logs webapp` → tìm stack trace.
- Health endpoint trả 503 → DB connection lỗi → check `DATABASE_URL` trong container: `docker compose exec webapp env | grep DATABASE_URL`.

### H3. Extension không sync được
- Curl health từ máy khác: `curl https://crm.example.com/api/health` phải 200.
- Curl sync với token: 
  ```sh
  curl -X POST https://crm.example.com/api/extension/sync/google-ads \
    -H "Authorization: Bearer YOUR_TOKEN" \
    -H "Content-Type: application/json" \
    -d '{"items":[]}'
  ```
  Phải trả 200 (không có items vẫn ok).
- Browser CORS lỗi? Caddyfile đã forward đúng.

### H4. Backup container không chạy
```sh
docker compose logs backup
ls -la backups/
```
Nếu file backup không tạo: check permission folder `backups/` (UID 999 trong container = postgres user).
```sh
sudo chown -R 999:999 backups/
```

---

## Phần I — Migrate từ docker-compose sang Kubernetes (advanced)

Khi scale lớn (10+ instance / multi-region):
1. DB → managed Postgres (RDS / Cloud SQL).
2. Webapp → 3+ replica sau ALB.
3. Backup → AWS Backup / GCP scheduled snapshot.
4. Caddy → ALB + cert manager.

File `docker-compose.yml` hiện tại dễ port sang Helm chart hoặc Kubernetes manifest. Skeleton có sẵn — viết sau khi có nhu cầu cụ thể.

---

## Lệnh tham khảo nhanh

```sh
# Status
docker compose ps
curl https://${DOMAIN}/api/health | jq

# Restart
docker compose restart webapp

# Update
git pull && docker compose up -d --build webapp

# Backup ngay
./scripts/backup-now.sh

# Restore
./scripts/restore.sh backups/lucky-crm-YYYYMMDD_HHMMSS.sql.gz

# Vào shell webapp
docker compose exec webapp sh

# Prisma Studio (xem DB)
docker compose exec webapp npx prisma studio --port 5555
# Forward port để truy cập từ máy local:
ssh -L 5555:localhost:5555 user@vps
# Mở browser: http://localhost:5555

# Xoá toàn bộ + bắt đầu lại (DANGER)
docker compose down -v  # xoá cả volume
```

---

## Cần help?

Paste 3 thứ:
1. Lệnh vừa chạy
2. Output đỏ trong `docker compose logs`
3. Output của `curl https://${DOMAIN}/api/health`
