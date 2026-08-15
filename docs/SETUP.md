# Setup local — Lucky CRM + Lucky Player extension

Hướng dẫn cài đặt cả webapp + extension trên máy Windows local để verify end-to-end **trước khi push lên domain riêng**. Mọi lệnh dưới đây test trên PowerShell (Windows 10/11). Git Bash dùng cùng cú pháp Unix nếu bạn quen hơn.

---

## 0. Prerequisites

| Tool | Version | Cách check |
|---|---|---|
| Node.js | **20.x LTS** trở lên (Next 15 cần ≥ 18.18) | `node -v` |
| npm | 10+ (đi kèm Node) | `npm -v` |
| Chrome | 114+ (cần `world: "MAIN"` content scripts) | `chrome://version` |
| Git (optional) | bất kỳ | `git --version` |

Nếu chưa có Node 20: tải LTS tại https://nodejs.org → install → restart PowerShell.

---

## 1. Cài Webapp (Lucky CRM)

### 1.1. Chuẩn bị `.env`

```powershell
cd "K:\CBC\CODE\LuckyCRM and LuckyPlayer\lucky-crm"
Copy-Item .env.example .env
notepad .env
```

Sửa 3 dòng (tối thiểu):

```
DATABASE_URL="file:./dev.db"
JWT_SECRET="<32+ ký tự random — paste output của Get-Random -Maximum 99999999>"
EXTENSION_DEVICE_TOKEN="<chuỗi bí mật cho extension — vd: lp-dev-abc123xyz>"
```

Sinh secret nhanh trong PowerShell:
```powershell
-join ((48..57 + 65..90 + 97..122) | Get-Random -Count 48 | ForEach-Object { [char]$_ })
```

Để trống `TELEGRAM_BOT_TOKEN`/`TELEGRAM_DEFAULT_CHAT_ID` cho local — cấu hình sau qua UI `/telegram`.

### 1.2. Install dependencies

```powershell
npm install
```

Hook `postinstall` sẽ tự chạy `prisma generate`. Nếu fail vì firewall/proxy, retry:

```powershell
npm install --no-audit --no-fund --prefer-offline
```

### 1.3. Tạo database + seed

```powershell
npm run prisma:push   # tạo dev.db + apply 14 model
npm run seed          # seed Owner + 3 employees + 3 projects + 5 CID mẫu
```

Bạn sẽ thấy:
```
Seed done. Login: owner@luckycrm.local / <SEED_ADMIN_PASSWORD bạn tự đặt>
Extension device token: <giá trị EXTENSION_DEVICE_TOKEN>
```

### 1.4. Run dev server

```powershell
npm run dev
```

Mở http://localhost:3000 → tự redirect `/login` → đăng nhập **`owner@luckycrm.local`** + `SEED_ADMIN_PASSWORD` bạn đã đặt trong `.env`.

**Verify nhanh:**
- `/dashboard` thấy 5 account + chart timeseries (giả lập).
- `/accounts` thấy 5 CID seeded với balance/threshold/payment.
- `/alerts` thấy 3 alert (PAYMENT_DUE_SOON, PAYMENT_ISSUE, ACCOUNT_SUSPENDED).
- `/users` (sidebar chỉ hiện khi role OWNER/ADMIN) → thấy user owner.
- `/audit-log` → thấy log `AUTH.LOGIN` của bạn vừa đăng nhập.

Nếu trang `/users`, `/telegram`, `/audit-log` không hiện trong sidebar → bạn không login bằng OWNER/ADMIN.

---

## 2. Cài Extension (Lucky Player)

### 2.1. Load unpacked vào Chrome

1. Mở Chrome → `chrome://extensions`
2. Bật toggle **Developer mode** (góc phải trên)
3. Bấm **Load unpacked** → chọn thư mục `K:\CBC\CODE\LuckyCRM and LuckyPlayer\lucky-player-ext`
4. Pin icon Lucky Player lên toolbar (click icon ghim 🧩)

### 2.2. Cấu hình endpoint

1. Click icon Lucky Player → bấm **Cài đặt**
2. Trong Options page:
   - **Endpoint base URL**: `http://localhost:3000`
   - **Device token**: dán **chính xác giá trị `EXTENSION_DEVICE_TOKEN`** trong `.env` của webapp
   - **Sync interval**: 1 phút (cho dễ test)
   - **Debug**: bật checkbox
3. Bấm **Lưu**
4. Bấm **Test ping background** → hiện `Background OK · hh:mm:ss`

### 2.3. Verify wire local OK

Vẫn ở Options:
- **Queue chờ POST** ban đầu hiện `0 persisted · 0 pending`.
- Bấm **Flush ngay** (chưa có data) → hiện `Bỏ qua: empty`.

OK — chưa có lỗi network nào.

---

## 3. Test end-to-end

### 3.1. Sync từ trang Google Ads thật

1. Mở 1 tab mới: https://ads.google.com/aw/overview?ocid=<bất kỳ CID nào của bạn>
2. Sau ~3-5 giây bạn thấy **bubble Lucky Player** xuất hiện góc phải-trên, hiển thị CID + Login email + mock financials.
3. Mở DevTools tab Google Ads (`F12`) → Console → thấy log `[Lucky Player] hook captured ...` xuất hiện liên tục.
4. Vào `chrome://extensions` → click **service worker** dưới Lucky Player → DevTools mới mở ra cho SW. Console hiện:
   ```
   [Lucky Player] rpc captured: BatchService/Batch cid: xxx-xxx-xxxx cidSource: rpc-meta size: 8421
   [Lucky Player] flush: { sent: 1, failed: 0, queued: 0, endpoint: 'http://localhost:3000' }
   ```
5. Quay về `http://localhost:3000/accounts` → bấm reload trình duyệt → **CID thật vừa sync xuất hiện** ở đầu list, status badge tự compute, balance/threshold/payment hiện đúng.

### 3.2. Sync tất cả CID trong Gmail (không cần mở từng tab)

1. Vào extension Options → section **Tài khoản đã phát hiện**
2. Sau bước 3.1, "Tổng đã phát hiện" tăng (extension đã gom CID từ RPC `__u` + DOM picker)
3. Bấm **Đồng bộ tất cả** → SW lần lượt mở tab nền cho từng CID chưa có snapshot, mỗi tab ~6-10s, đóng tự
4. Bấm **Hiển thị danh sách** thấy `[✓] xxx-xxx-xxxx · accountName · sources:` cho từng CID đã sync xong
5. Webapp `/accounts` thấy toàn bộ CID xuất hiện

### 3.3. Test alert engine

Trong webapp:
1. `/alerts` thấy thêm alert nếu CID nào billing < 5 ngày, hoặc payment issue, hoặc campaign mới được phát hiện
2. Bấm **Ack / Resolve / Ignore** trên 1 alert → reload page thấy status đổi
3. Vào `/audit-log` → thấy log `ALERT.RESOLVED` của vừa rồi

### 3.4. Test Telegram (optional)

1. Chat với **@BotFather** trên Telegram → `/newbot` → lấy token (dạng `123456:ABC...`)
2. Tạo group/channel → mời bot vào → gửi 1 message bất kỳ
3. Mở https://api.telegram.org/bot<TOKEN>/getUpdates → tìm `"chat":{"id": -100123456}` → copy id
4. Vào `http://localhost:3000/telegram` → thêm config:
   - Name: `Dev test`
   - Kind: `DEFAULT`
   - Bot token: paste
   - Chat ID: paste
5. Bấm **Test** → group nhận được `✅ Lucky CRM · Test message...`
6. Trigger 1 alert thật (vd resolve rồi reopen) → group nhận alert format đầy đủ

### 3.5. Test Logs export (debug)

Nếu extension chạy lạ:
1. Vào extension Options → section **Logs**
2. Bấm **Copy Logs** → 800 dòng gần nhất (SW + content script + cycler + discovery + DOM merge) copy vào clipboard
3. Paste vào chat gửi mình check

---

## 4. Troubleshooting

| Triệu chứng | Nguyên nhân | Fix |
|---|---|---|
| `npm install` fail `EACCES`/`EPERM` | Antivirus/admin folder | Mở PowerShell as Administrator hoặc dời project sang `C:\Users\TGC\...` |
| `prisma:push` báo `error: P1000 Authentication failed` | Bạn đổi DATABASE_URL sang Postgres mà chưa setup | Reset về `DATABASE_URL="file:./dev.db"` |
| `npm run seed` báo `Unique constraint failed` | DB đã có data cũ | Chạy `npm run reset` (force-reset DB + seed lại) |
| Webapp mở trắng / lỗi `Cannot find module '@prisma/client'` | `prisma generate` chưa chạy | `npx prisma generate` rồi `npm run dev` lại |
| Extension không gửi data về localhost | Endpoint sai, hoặc token sai, hoặc `https://` thay vì `http://` | Check Options endpoint = `http://localhost:3000` (không `https`), token khớp `.env` |
| `/accounts` thấy không có CID mới mặc dù extension log `flush ok` | Webapp đang chạy port khác | Verify `npm run dev` đang lắng nghe `:3000`. Stop + restart |
| Bubble không hiện trên Google Ads | Extension chưa reload sau khi sửa code, hoặc Chrome bị cache MAIN-world script | `chrome://extensions` → bấm reload (🔄) trên Lucky Player → mở tab ads.google.com mới (không reload tab cũ) |
| Telegram test 401 | Bot token sai | Kiểm tra lại token, không có space đầu/cuối |
| Telegram test 400 chat_not_found | Bot chưa join group, hoặc chat_id sai dấu (chat group bắt đầu bằng `-100`) | Mời bot vào group rồi gửi message; copy lại id từ `/getUpdates` |

---

## 5. Khi chuẩn bị push lên domain riêng

1. **Đổi sang Postgres**: trong `lucky-crm/prisma/schema.prisma`:
   ```prisma
   datasource db {
     provider = "postgresql"
     url      = env("DATABASE_URL")
   }
   ```
   Trong production `.env`:
   ```
   DATABASE_URL="postgresql://user:pass@host:5432/luckycrm"
   ```
   Chạy:
   ```sh
   npm run prisma:push
   npm run seed
   ```

2. **Đổi `JWT_SECRET`** sang chuỗi random 64+ ký tự. Không reuse secret dev.

3. **Rotate `EXTENSION_DEVICE_TOKEN`** sang token mới. Update token này vào Options của mọi GPM profile (hoặc deploy via `chrome.storage.managed` policy của GPM).

4. **Build webapp**:
   ```sh
   npm run build
   npm run start    # port 3000
   ```
   Hoặc đứng sau Nginx/Caddy reverse proxy + HTTPS. Khi server đã có HTTPS, extension endpoint phải đổi thành `https://yourdomain.com`.

5. **Extension build**: zip `lucky-player-ext/` (loại trừ `.git`, không loại trừ `GPMInfo.json`) → upload lên GPM extensions folder cho mọi profile auto-load.

6. **Backup**: SQLite `dev.db` không nên đem lên prod. Sau khi switch Postgres, set up `pg_dump` daily.

7. **Telegram cho prod**: tạo bot riêng cho prod (đừng share token với dev). Add config DEFAULT cho group chung của owner. Tạo thêm config PROJECT cho từng team group.

---

## 6. Lệnh tham khảo nhanh

```powershell
# Webapp
cd "K:\CBC\CODE\LuckyCRM and LuckyPlayer\lucky-crm"
npm install                # cài + auto prisma generate
npm run prisma:push        # apply schema vào dev.db
npm run seed               # seed mẫu
npm run dev                # http://localhost:3000
npm run prisma:studio      # GUI DB browser http://localhost:5555
npm run reset              # nuke + seed lại
npm run build              # production build

# Quick checks
node -v                    # ≥ 20
npm list next              # 15.x
Get-Content .env           # verify config
```

---

## 7. Gửi feedback / bug

Nếu có lỗi bất kỳ, gửi mình 3 thứ:
1. **Logs extension**: Options → Copy Logs (800 dòng)
2. **SW console**: chrome://extensions → service worker → DevTools console → copy 50 dòng cuối
3. **Webapp logs**: terminal đang chạy `npm run dev` → copy stack trace

Reload extension + reload webapp giải quyết được 70% issue.
