# Cài đặt Lucky CRM trên máy local — Hướng dẫn từng bước cho người mới

Guide này viết cho người **chưa biết code / chưa từng dùng Node.js**. Làm đúng tuần tự, không bỏ bước. Mỗi bước có "kỳ vọng thấy gì" để bạn biết đã làm đúng chưa.

⏱ **Tổng thời gian:** ~20 phút lần đầu.

---

## Phần A — Chuẩn bị máy (10 phút, 1 lần duy nhất)

### Bước 1. Cài Node.js

Node.js là môi trường để chạy webapp. Tải bản LTS:

1. Mở https://nodejs.org/en/download
2. Tải **"Windows Installer (.msi)"** → bản **20.x LTS** (số 20 hoặc 22).
3. Mở file vừa tải → **Next** → **Next** → tick **"Automatically install the necessary tools..."** (nếu hỏi) → **Install**.
4. Chờ chạy xong → **Finish**.

**Kiểm tra:** Mở **PowerShell** (bấm Start, gõ "powershell", Enter):
```powershell
node -v
npm -v
```
Phải thấy 2 số version như `v20.18.0` và `10.x.x`. Nếu báo "not recognized" → restart máy rồi thử lại.

### Bước 2. Fix lỗi PowerShell chặn script (lỗi bạn vừa gặp)

Mặc định Windows chặn chạy `npm.ps1`. Sửa 1 lần:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```
- Khi hỏi confirmation → gõ **`A`** rồi Enter.

**Verify:**
```powershell
Get-ExecutionPolicy -Scope CurrentUser
```
Phải in `RemoteSigned`.

> 💡 Nếu công ty bạn quản trị máy chặn cả lệnh này → dùng **Command Prompt** (cmd) thay vì PowerShell cho mọi lệnh sau. Mở cmd: Start → gõ "cmd" → Enter. Cú pháp lệnh giống hệt, chỉ khác là `cmd` không cần policy.

### Bước 3. Cài Chrome (nếu chưa có)

Cần Chrome **114+** để load extension. Mọi Chrome bản 2024+ đều đủ. Check version: mở Chrome → gõ `chrome://version` → dòng đầu hiện version.

---

## Phần B — Cài Webapp Lucky CRM (5 phút)

### Bước 4. Vào folder project

Mở PowerShell, chạy:
```powershell
cd "K:\CBC\CODE\LuckyCRM and LuckyPlayer\lucky-crm"
```

> ⚠️ Quan trọng: phải có **dấu nháy kép** vì path có space ("LuckyCRM and LuckyPlayer").

**Verify:** gõ `dir` → phải thấy các file `package.json`, `prisma`, `src`, `README.md`.

### Bước 5. Tạo file `.env`

File `.env` chứa cấu hình bí mật (DB path, secret key, token cho extension).

```powershell
Copy-Item .env.example .env
notepad .env
```

Notepad mở ra. **Sửa 2 dòng sau** (tìm trong file):

#### Dòng 1: `JWT_SECRET`
Đây là key để mã hoá cookie đăng nhập. **Phải đổi sang chuỗi random 32+ ký tự**, đừng để mặc định.

Sinh chuỗi random nhanh — quay lại PowerShell, dán:
```powershell
-join ((48..57 + 65..90 + 97..122) | Get-Random -Count 48 | ForEach-Object { [char]$_ })
```
Sẽ in ra 1 chuỗi như `aBc7XyZ12pQrS9NmKlPoIuYtR3vBnMfDdGgHhJjKkLl`. Copy.

Quay lại notepad, sửa:
```
JWT_SECRET="aBc7XyZ12pQrS9NmKlPoIuYtR3vBnMfDdGgHhJjKkLl"
```
(thay bằng chuỗi của bạn — giữ dấu nháy kép)

#### Dòng 2: `EXTENSION_DEVICE_TOKEN`
Đây là Bearer token mà extension gửi kèm mỗi request lên webapp. Đặt 1 chuỗi dễ nhớ hoặc cũng random:
```
EXTENSION_DEVICE_TOKEN="lp-dev-token-xyz123"
```

**Lưu file** (Ctrl+S) → đóng notepad.

### Bước 6. Cài dependencies

Vẫn ở PowerShell trong folder `lucky-crm`:
```powershell
npm install
```

Sẽ chạy 1-3 phút lần đầu. Có thể có warning `WARN deprecated ...` — bỏ qua. **Chỉ lo nếu có dòng đỏ `npm ERR!`**.

**Kỳ vọng kết thúc:**
```
added 387 packages, and audited 388 packages in 90s
...
✔ Generated Prisma Client (5.22.0) to .\node_modules\@prisma\client in 235ms
```

### Bước 7. Tạo database + dữ liệu mẫu

```powershell
npm run prisma:push
```
**Kỳ vọng:**
```
🚀  Your database is now in sync with your Prisma schema.
✔ Generated Prisma Client ...
```

Lệnh này tạo file `dev.db` (SQLite) trong folder `prisma/`.

```powershell
npm run seed
```
**Kỳ vọng:**
```
Seed done. Login: owner@luckycrm.local / <SEED_ADMIN_PASSWORD bạn tự đặt>
Extension device token: lp-dev-token-xyz123
```

> Token in ra phải khớp với `.env` bạn vừa cấu hình.

### Bước 8. Chạy webapp

```powershell
npm run dev
```

**Kỳ vọng:**
```
  ▲ Next.js 15.1.6
  - Local:        http://localhost:3000
  - Network:      http://192.168.x.x:3000

 ✓ Starting...
 ✓ Ready in 2.5s
```

**KHÔNG ĐÓNG TERMINAL NÀY** — webapp sẽ tắt theo. Để chạy lệnh khác, mở PowerShell window mới.

### Bước 9. Login

Mở Chrome → vào http://localhost:3000

Tự redirect sang `/login`. Đăng nhập:
- **Email:** `owner@luckycrm.local`
- **Password:** `<SEED_ADMIN_PASSWORD bạn tự đặt trong .env>`

(Đăng nhập bằng cặp email + password bạn cấu hình trong `.env`)

**Kỳ vọng:** vào trang `/dashboard` với 7 card chỉ số + biểu đồ line + bảng campaign monitoring.

Click thử các tab sidebar:
- **Dashboard** — tổng quan
- **Accounts** — 8 CID mockup (Nova Retail, Aster Beverages, Meridian Travel, Cobalt Apparel, Zenith Education, Orion Media, Solstice Wellness, Vertex SaaS)
- **Campaigns** — 32 campaign mockup
- **Alerts** — 3 alert seed
- **Gmail identity M:M** — 3 gmails × 4 GPM profiles với overlap testing
- **Telegram** — trống
- **Users** — 1 user owner
- **Audit log** — log đăng nhập của bạn

Nếu thấy tất cả các trang trên → **webapp OK 100%**, chuyển sang Phần C.

---

## Phần C — Cài Extension (5 phút)

### Bước 10. Load extension vào Chrome

1. Mở Chrome (cùng cửa sổ với webapp đang chạy)
2. Gõ vào ô địa chỉ: `chrome://extensions` → Enter
3. **Bật toggle "Developer mode"** ở góc phải trên (nút trượt sang phải, hiện màu xanh)
4. Bấm nút **"Load unpacked"** xuất hiện phía trên trái
5. Trong cửa sổ chọn folder, navigate đến:
   `K:\CBC\CODE\LuckyCRM and LuckyPlayer\lucky-player-ext`
6. Click vào folder `lucky-player-ext` 1 lần (chọn folder, không vào trong) → bấm **Select Folder**

**Kỳ vọng:** xuất hiện card extension **"Lucky Player"** version `0.1.0`, có icon ghép hình puzzle (vì chưa add icon thật).

### Bước 11. Pin icon Lucky Player lên toolbar

1. Bấm icon ghép hình (🧩) ở góc phải Chrome (cạnh thanh địa chỉ)
2. Tìm "Lucky Player" trong dropdown
3. Bấm cái 🖈 (pin) bên phải → icon sẽ xuất hiện cố định trên toolbar

### Bước 12. Cấu hình extension

1. Click icon **Lucky Player** trên toolbar
2. Popup hiện ra với "Status: Chưa sync" — đúng vì chưa config xong
3. Bấm nút **"Cài đặt"** trong popup → mở tab Options

Trong tab Options, điền:

| Trường | Giá trị |
|---|---|
| Endpoint base URL | `http://localhost:3000` |
| Device token | **paste chính xác `EXTENSION_DEVICE_TOKEN` từ `.env`** (vd: `lp-dev-token-xyz123`) |
| Chu kỳ sync (phút) | `1` (để test nhanh) |
| Debug | ✓ tick |

Bấm **Lưu** (nút đen) → hiện chữ xanh "Đã lưu".

### Bước 13. Test extension ↔ webapp

Vẫn ở Options, bấm **"Test ping background"**.

**Kỳ vọng:** hiện chữ xanh `Background OK · 09:25:43` (giờ hiện tại).

Nếu không thấy → reload extension (`chrome://extensions` → bấm 🔄 trên card Lucky Player) → vào lại Options → bấm lại.

---

## Phần D — Test end-to-end (5 phút)

### Bước 14. Sync 1 tài khoản Google Ads thật

1. Mở tab Chrome mới
2. Vào https://ads.google.com (đăng nhập Gmail có Google Ads nếu chưa)
3. Chọn 1 tài khoản bất kỳ — URL sẽ giống `https://ads.google.com/aw/overview?ocid=123456789...`
4. **Sau 3-5 giây**, ở góc phải-trên trang Google Ads, xuất hiện 1 **bubble nhỏ** của Lucky Player hiển thị:
   - Tài khoản, CID (xxx-xxx-xxxx), Login email
   - Status, Limit ẩn, Số dư, Tổng chi tiêu, Card payment
   - 3 nút: Sync Now / Mở CRM / Cài đặt

> 💡 Nếu bubble không hiện: F12 mở DevTools → Console → tìm log `[Lucky Player]`. Reload tab. Nếu vẫn không có → vào `chrome://extensions` reload Lucky Player → mở tab mới.

### Bước 15. Verify dữ liệu đã sync về webapp

1. Quay về tab webapp `http://localhost:3000/accounts`
2. Bấm **F5** (reload)
3. **Kỳ vọng:** CID của tài khoản Google Ads vừa mở **xuất hiện ở đầu list** (cạnh 5 CID seed mẫu)

Click vào CID đó → trang detail hiển thị balance, threshold, payment method, campaigns... **dữ liệu thật** từ Google Ads.

### Bước 16. Sync TẤT CẢ tài khoản trong Gmail (auto)

Mặc dù bạn chỉ mở 1 tab, mỗi Gmail có thể có 30-50 tài khoản. Extension tự gom danh sách CID:

1. Vào extension Options
2. Cuộn xuống section **"Tài khoản đã phát hiện"**
3. **Tổng đã phát hiện** sẽ là `N` (tất cả CID mà Google Ads bảo "user này access được")
4. Bấm **"Đồng bộ tất cả"**
5. Quan sát "Cycle status" — sẽ chạy `running 5/30 (ok 5, fail 0) · current: 706-741-0433`
6. Extension tự mở tab nền cho từng CID, capture, đóng — bạn thấy tab Chrome nháy nhanh
7. Sau ~30s × số CID (hoặc bấm "Huỷ cycle" để dừng), tất cả CID có snapshot

Quay lại webapp `/accounts` reload → toàn bộ CID Gmail của bạn đã sync.

---

## Phần E — Bonus: Telegram alert (optional, 5 phút)

### Bước 17. Tạo Telegram bot

1. Mở Telegram (mobile/desktop), tìm **@BotFather**
2. Bấm Start → gõ `/newbot`
3. Đặt tên bot (vd: "Lucky CRM Alert") → BotFather hỏi username
4. Đặt username kết thúc bằng `bot` (vd: `lucky_crm_alert_bot`)
5. BotFather trả về **token** dạng `1234567890:ABCdefGHIjklMNOpqr...` — **copy token này**

### Bước 18. Lấy chat ID

1. Tạo group Telegram (hoặc dùng group sẵn có)
2. Vào group → bấm tên group → "Add member" → thêm bot vừa tạo
3. Trong group, gõ `/start` (gửi 1 message bất kỳ cũng được)
4. Trên Chrome, mở URL (thay `<TOKEN>` bằng token bot):
   `https://api.telegram.org/bot<TOKEN>/getUpdates`
5. Tìm `"chat":{"id":-100xxxxxxxxxx,...}` — copy số đó (gồm cả dấu `-`)

### Bước 19. Cấu hình Telegram trong webapp

1. Vào `http://localhost:3000/telegram`
2. Section "Thêm config":
   - **Tên config:** `Default test`
   - **Kind:** `DEFAULT (mọi alert)`
   - **Bot token:** paste token
   - **Chat ID:** paste chat id
3. Bấm **Thêm**
4. Trong table xuất hiện config mới → bấm **Test**

**Kỳ vọng:** Telegram group nhận message:
```
✅ Lucky CRM
Test message từ Telegram config — kết nối OK.
```

Sau đó, mỗi khi alert engine tạo alert mới (vd payment due soon, spend spike, suspended account) → group tự nhận thông báo format đầy đủ.

---

## Phần F — Khi gặp lỗi

### F1. Lỗi PowerShell `cannot be loaded`
Xem **Phần A bước 2** — chạy `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

### F2. `node -v` báo "not recognized"
Restart PowerShell sau khi cài Node. Vẫn lỗi → uninstall Node, cài lại, restart máy.

### F3. `npm install` chạy mãi không xong / fail
- Check kết nối internet
- Thử dùng VPN nếu công ty chặn npm registry
- Hoặc set registry mirror:
  ```powershell
  npm config set registry https://registry.npmmirror.com
  npm install
  ```

### F4. `npm run prisma:push` báo `P1000` hoặc `cannot find file:./dev.db`
File `.env` thiếu hoặc sai. Verify:
```powershell
Get-Content .env
```
Phải thấy dòng `DATABASE_URL="file:./dev.db"`. Nếu không có → mở `.env.example` copy lại.

### F5. Login không được, lỗi "invalid"
DB chưa có user. Chạy lại seed:
```powershell
npm run seed
```
Nếu lỗi "unique constraint" → reset DB:
```powershell
npm run reset
```
(Lệnh `reset` xoá DB + seed lại từ đầu.)

### F6. Trang web hiện "Failed to load page"
Đã có error boundary in chi tiết — copy block đỏ trong trang + log terminal `npm run dev` (50 dòng cuối) → paste cho dev check.

### F7. Bubble extension không hiện trên ads.google.com
1. Reload extension: `chrome://extensions` → 🔄 trên Lucky Player
2. **Mở tab Google Ads mới** (không reload tab cũ — extension chỉ inject vào tab mới sau khi reload)
3. Vẫn không → F12 → Console — tìm error đỏ → paste cho dev

### F8. Extension Options không thấy CID sync về webapp
1. Verify Endpoint = `http://localhost:3000` (không `https`, không port khác)
2. Verify Device token khớp `.env` của webapp (case-sensitive)
3. Verify webapp `npm run dev` vẫn đang chạy (terminal không bị tắt)
4. Vào extension Options → **Copy Logs** → paste cho dev → 70% trường hợp tìm ra lỗi ở 5 dòng đầu

### F9. Telegram test báo 401
Bot token sai. Copy lại từ BotFather (đừng có space đầu/cuối).

### F10. Telegram test báo `chat not found`
Bot chưa join group, hoặc chat ID sai. Group ID phải bắt đầu bằng `-100`. Mời lại bot, gửi message, lấy lại id từ `/getUpdates`.

---

## Phần G — Sau khi test xong, push lên domain

Khi sẵn sàng deploy, xem [SETUP.md](SETUP.md) **Phần 5 "Khi chuẩn bị push lên domain riêng"** — 7 bước: switch sang Postgres, rotate secrets, build, reverse proxy + HTTPS, backup database.

---

## Lệnh tham khảo nhanh

```powershell
# Đổi folder
cd "K:\CBC\CODE\LuckyCRM and LuckyPlayer\lucky-crm"

# Webapp
npm install                # cài deps (1 lần)
npm run prisma:push        # tạo / sync DB
npm run seed               # tạo data mẫu
npm run dev                # chạy http://localhost:3000

# Reset DB (xoá data + seed lại)
npm run reset

# Mở Prisma Studio (GUI xem DB)
npm run prisma:studio      # http://localhost:5555

# Stop dev server: Ctrl+C trong terminal
```

---

**Cần help?** Paste 3 thứ vào chat:
1. Lệnh bạn vừa chạy
2. Output đỏ trong terminal
3. Bước nào trong guide này
