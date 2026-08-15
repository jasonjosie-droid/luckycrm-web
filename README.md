# Lucky CRM webapp (Phase 8)

Webapp Next.js + Prisma + Postgres/SQLite cho hệ thống Lucky CRM. Phase này thay thế echo server: nhận sync từ Lucky Player extension, lưu vào DB, hiển thị dashboard / accounts / campaigns / alerts.

## Stack

- Next.js 14 App Router + TypeScript
- TailwindCSS (palette trắng/xám/đen + green/red, dark mode toggle)
- Prisma 5 + SQLite (mặc định dev) → đổi sang Postgres bằng cách sửa `prisma/schema.prisma`
- Recharts (line chart)
- JWT cookie auth (`jose` + `bcryptjs`)

## Setup local

```sh
cd lucky-crm
cp .env.example .env       # chỉnh JWT_SECRET + EXTENSION_DEVICE_TOKEN
npm install
npm run prisma:push        # tạo SQLite + apply schema
npm run seed               # tạo owner + 3 employees + 3 projects + 5 CIDs với mock campaigns + alerts
npm run dev                # http://localhost:3000
```

Login mặc định (cấu hình trong `.env`):
- email: `owner@luckycrm.local`
- password: `<SEED_ADMIN_PASSWORD bạn tự đặt>`

Extension device token (Bearer): từ `.env` `EXTENSION_DEVICE_TOKEN`.

## Cấu trúc

```
lucky-crm/
├── prisma/
│   ├── schema.prisma       # 11 model: User, Employee, Project, LoginEmail, GoogleAdsAccount,
│   │                       # Campaign, CampaignDailyMetric, BillingSnapshot, Alert,
│   │                       # ExtensionDevice, SyncLog
│   └── seed.mjs            # 5 CID mẫu (Master Prompt) + mock campaigns + alerts
├── src/
│   ├── lib/
│   │   ├── db.ts           # Prisma singleton
│   │   ├── auth.ts         # JWT cookie + checkDeviceToken
│   │   ├── format.ts       # fmtMoney/fmtNumber/fmtPct/relTime
│   │   └── cid.ts          # normalizeCid + computeAccountStatus
│   ├── components/
│   │   ├── Sidebar.tsx     # Nav + theme toggle + logout
│   │   ├── StatCard.tsx
│   │   ├── Badge.tsx       # status → màu green/red/gray
│   │   └── TrendChart.tsx  # Recharts line
│   └── app/
│       ├── layout.tsx
│       ├── page.tsx        # redirect → /dashboard hoặc /login
│       ├── login/page.tsx
│       ├── (dash)/
│       │   ├── layout.tsx          # Sidebar + content
│       │   ├── dashboard/page.tsx  # 7 card + line chart + monitoring table
│       │   ├── accounts/page.tsx
│       │   ├── accounts/[cid]/page.tsx
│       │   ├── campaigns/page.tsx
│       │   ├── employees/page.tsx
│       │   ├── projects/page.tsx
│       │   ├── alerts/page.tsx
│       │   └── extension-guide/page.tsx
│       └── api/
│           ├── auth/{login,logout}/route.ts
│           ├── extension/
│           │   ├── sync/google-ads/route.ts   # POST envelope → upsert accounts/campaigns + daily metric + billing snapshot
│           │   ├── register/route.ts          # POST deviceId → trả deviceToken
│           │   └── heartbeat/route.ts
│           ├── dashboard/overview/route.ts
│           ├── dashboard/timeseries/route.ts
│           └── accounts/route.ts
```

## Endpoint extension

| Endpoint | Method | Auth |
|---|---|---|
| `/api/extension/register` | POST | none (trả về deviceToken) |
| `/api/extension/sync/google-ads` | POST | `Authorization: Bearer <EXTENSION_DEVICE_TOKEN>` |
| `/api/extension/heartbeat` | POST | Bearer |

Envelope schema khớp 1-1 với `lucky-player-ext/src/lib/sync-client.js` (Master Prompt mục 5.5).

## Kết nối extension

1. Chạy `npm run dev` ở `lucky-crm/` → mở `http://localhost:3000`, đăng nhập.
2. Mở extension Options → set Endpoint = `http://localhost:3000`, Device token = `EXTENSION_DEVICE_TOKEN` trong `.env`.
3. Mở `ads.google.com` → bubble capture → sync về webapp.
4. Refresh `/accounts` thấy CID thật xuất hiện.
5. Bấm **Đồng bộ tất cả** trong extension Options để cycler quét toàn bộ CID Gmail và sync về.

## Đổi sang Postgres (production)

Sửa `prisma/schema.prisma`:
```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}
```
Đổi `DATABASE_URL` trong `.env`:
```
DATABASE_URL="postgresql://user:pass@host:5432/luckycrm"
```
Chạy lại:
```sh
npm run prisma:push
npm run seed
```

## Alert engine + Telegram (Phase 9)

Sau khi mỗi item của sync envelope upsert xong (`POST /api/extension/sync/google-ads`), `evaluateAccount(accountId, { newCampaignIds })` chạy 9 rule trên account + từng campaign:

| Rule | Severity | Điều kiện |
|---|---|---|
| PAYMENT_DUE_SOON | HIGH / CRITICAL (≤1 ngày) | `billingRemainingDays` trong 0..5 |
| PAYMENT_ISSUE | CRITICAL | `paymentStatus` ≠ OK/PENDING/VALID |
| ACCOUNT_SUSPENDED | CRITICAL | status SUSPENDED/DISABLED/CANCELLED |
| ACCOUNT_LIMITED | HIGH | status LIMITED |
| ACCOUNT_NOT_SYNCED | MEDIUM/HIGH | `lastSyncAt` > 1h (đánh giá khi user bấm "Quét lại stale accounts" trên `/alerts`) |
| NEW_CAMPAIGN_DETECTED | LOW | Campaign mới chưa từng có trên CID |
| CAMPAIGN_ENABLED_NO_SPEND | MEDIUM | status ENABLED nhưng impressions=0 + clicks=0 |
| CAMPAIGN_SPEND_SPIKE | MEDIUM/HIGH | `cost > avg(3 ngày trước) × 1.5` (×2 → HIGH) |
| CTR_DROP | MEDIUM | `ctr < avg × 0.5` (skip nếu avg < 1%) |
| CPC_SPIKE | MEDIUM | `avgCpc > avg × 1.5` |

**Idempotent**: mỗi rule có khoá `(type, relatedCid, relatedCampaignId?)`. Khi rule fire lại, alert OPEN tồn tại được cập nhật `lastSeenAt` + `severity`, không tạo bản ghi mới. Resolve / Ignore từ UI Alerts.

**Telegram dispatch**: khi alert OPEN mới được tạo, `dispatchAlertTelegram` gửi song song tới mọi target:
- Env `TELEGRAM_BOT_TOKEN` + `TELEGRAM_DEFAULT_CHAT_ID` (zero-config DEFAULT).
- Config DB kind = DEFAULT (mọi alert).
- Config DB kind = PROJECT khớp `projectId` của tài khoản.

Log mỗi message vào `TelegramMessageLog` (status SENT/FAILED + error).

### Endpoint Phase 9

| Endpoint | Method | Mô tả |
|---|---|---|
| `/api/alerts/[id]/action` | POST `{action: ACKNOWLEDGED\|RESOLVED\|IGNORED\|OPEN}` | Đổi status alert |
| `/api/alerts/run` | POST | Quét toàn bộ tài khoản tìm stale (>1h chưa sync) |
| `/api/telegram` | GET / POST | List + thêm config |
| `/api/telegram/[id]` | PUT / DELETE | Update / xoá config |
| `/api/telegram/test` | POST `{configId}` hoặc `{botToken,chatId}` | Gửi test message |

### Setup Telegram trong 3 bước

1. Chat với `@BotFather` → `/newbot` → lấy token.
2. Mời bot vào group/channel → gửi 1 message → lấy `chat.id` từ `https://api.telegram.org/bot<TOKEN>/getUpdates`.
3. Vào `/telegram` trong Lucky CRM → thêm config DEFAULT → bấm Test. HOẶC set `TELEGRAM_BOT_TOKEN` + `TELEGRAM_DEFAULT_CHAT_ID` trong `.env`.

## RBAC + Audit log (Phase 10)

5 role theo Master Prompt 4.1 + access filter:

| Role | Accounts thấy được | Có thể write | Quản lý user | Xem audit log |
|---|---|---|---|---|
| OWNER | Tất cả | Tất cả + chỉ OWNER mới đổi role OWNER | Có | Có |
| ADMIN | Tất cả | Tất cả ngoại trừ đổi OWNER | Có (trừ OWNER) | Có |
| MANAGER | Project mình owner + CID gán cho mình | Ack/Resolve alerts | Không | Không |
| MEDIA_BUYER | Chỉ CID `assignedEmployeeId = mình` | Ack/Resolve alerts của CID của mình | Không | Không |
| VIEWER | Tất cả (read-only filter qua UI) | Không | Không | Không |

Access filter ([src/lib/access.ts](src/lib/access.ts)) áp dụng tự động trên `/accounts`, `/campaigns`, `/alerts`. MEDIA_BUYER không có `employeeId` → không thấy gì.

**Audit log** ([AuditLog](prisma/schema.prisma)) ghi mọi mutate:
- `AUTH.LOGIN`, `AUTH.LOGIN_FAIL` (no-user / bad-password / inactive), `AUTH.LOGOUT`.
- `ALERT.ACKNOWLEDGED` / `RESOLVED` / `IGNORED` / `OPEN`.
- `TELEGRAM.CREATE` / `UPDATE` / `DELETE`.
- `USER.CREATE` / `UPDATE` / `DEACTIVATE`.

Mỗi log lưu `userEmail`, `action`, `target`, `targetId`, `metaJson` (JSON.stringify body change), `ipAddress`.

Vào `/audit-log` (ADMIN+) → filter qua URL query `?action=AUTH.LOGIN_FAIL` hoặc `?userEmail=owner`. Index sẵn trên `(action, userId, createdAt)`.

### Endpoint Phase 10

| Endpoint | Method | Role |
|---|---|---|
| `/api/users` | GET / POST | ADMIN+ |
| `/api/users/[id]` | PUT (role/password/employee) / DELETE (deactivate) | ADMIN+ (chỉ OWNER đổi OWNER) |
| `/api/audit-log` | GET (filter action/userEmail) | ADMIN+ |

## CRUD Employees / Projects / Account assignment + Import JSON + Filters (Phase 11)

- **Employees CRUD** `/employees` — MANAGER+ tạo + sửa role/email/phone/telegram; ADMIN+ disable. Audit `EMPLOYEE.CREATE/UPDATE/DISABLE`.
- **Projects CRUD** `/projects` — MANAGER+ tạo + sửa owner; ADMIN+ disable. Audit `PROJECT.CREATE/UPDATE/DISABLE`.
- **Account assignment** trong `/accounts/[cid]` — dropdown gán project + employee + textarea note. PUT `/api/accounts/[cid]`. Audit `ACCOUNT.UPDATE_ASSIGN`.
- **Manual JSON Import** `/import` — paste envelope JSON (cùng schema extension gửi) → upsert + alert engine. Có nút Reset sample tự gen mẫu CID `111-222-3333`. POST `/api/import/json` (session auth, không cần device token). Audit `IMPORT.JSON`.
- **Filters trên `/accounts`** — search (CID/name), status dropdown (7 option), project dropdown, employee dropdown. URL params persist (chia sẻ link được). Đầu trang có 7 stat card click filter theo status.
- **Health Center widget** — 7 cards status (OK xanh / suspended/issue/limited đỏ / no-data xám), click 1 card → filter list bên dưới.

### Endpoint Phase 11

| Endpoint | Method | Role |
|---|---|---|
| `/api/import/json` | POST | MEDIA_BUYER+ |
| `/api/employees` | GET / POST | GET: bất kỳ, POST: MANAGER+ |
| `/api/employees/[id]` | PUT / DELETE | PUT: MANAGER+, DELETE: ADMIN+ |
| `/api/projects` | GET / POST | GET: bất kỳ, POST: MANAGER+ |
| `/api/projects/[id]` | PUT / DELETE | PUT: MANAGER+, DELETE: ADMIN+ |
| `/api/accounts/[cid]` | PUT | MEDIA_BUYER+ |

## Trạng thái MVP — đầy đủ checklist Master Prompt Phụ lục B

| Item | Status |
|---|---|
| Login với user seed | ✓ Done |
| Role OWNER/ADMIN/MANAGER/MEDIA_BUYER/VIEWER | ✓ Done |
| Dashboard có số liệu tổng quan | ✓ Done |
| Accounts page list CID | ✓ Done + filter + health center |
| Campaigns page list campaign | ✓ Done |
| Employees page **gán account/project** | ✓ Done |
| Projects page **gom CID** | ✓ Done |
| Alerts page resolve/ack | ✓ Done |
| **Manual JSON import** | ✓ Done |
| Extension register device | ✓ Done |
| Extension heartbeat | ✓ Done |
| Extension sync payload mẫu | ✓ Done |
| Telegram test message | ✓ Done |
| Không lưu cookie/password/token Google | ✓ Done |
| README chạy local | ✓ Done ([SETUP.md](../SETUP.md), [INSTALL.md](../INSTALL.md)) |

## Tasks + KPI + Manager Goals (Phase 12)

Phase 12 implement 3 module performance management ghép lại:

### Tasks `/tasks`
- Task có status TODO / IN_PROGRESS / DONE / CANCELED, priority LOW/MEDIUM/HIGH/URGENT, due date, gán employee + CID liên quan.
- **Access**: MANAGER+ thấy mọi task, MEDIA_BUYER/VIEWER chỉ thấy task của mình.
- **Write**: MEDIA_BUYER+ tạo + update task của mình; MANAGER+ assign/delete bất kỳ task.
- 4 stat cards đầu trang count theo status (click → filter), form filter status + assignee, form tạo task inline.
- Inline edit status dropdown (auto set `completedAt` khi → DONE).
- Audit `TASK.CREATE / UPDATE / DELETE`.

### KPI `/kpi`
- Auto-compute per-employee từ data hiện tại:
  - Accounts count + Campaigns count + Total spend + Clicks + Impressions + Avg CTR.
  - Tasks TODO / IN_PROGRESS / DONE / **Overdue** (dueDate < today + chưa DONE).
- Period selector (YYYY-MM), default current month.
- Goals progress bar inline cho từng metric — màu green nếu ≥100%, xám nếu ≥70%, đỏ nếu < 70%.
- Access: MANAGER+ thấy mọi nhân sự, khác chỉ thấy KPI của mình.

### Manager Goals (trong /kpi)
- MANAGER+ set target cho từng nhân sự per period per type (SPEND/CLICKS/CTR/TASKS).
- Idempotent — `upsert` theo `(employeeId, period, type)` → update if exists.
- `lib/kpi.ts::computeEmployeeKpis(period)` đối chiếu target với actual data, trả `pct` đã clamp 200%.
- Audit `GOAL.UPSERT / DELETE`.

### Schema Phase 12 (+2 model)

```prisma
model Task { id, title, description, status, priority, assignedEmployeeId, relatedCid, relatedCampaignId, dueDate, completedAt, createdById }
model Goal { id, employeeId, period, type, targetValue, unit, note }  // unique (employeeId, period, type)
```

### Endpoint Phase 12

| Endpoint | Method | Role |
|---|---|---|
| `/api/tasks` | GET (filter status/employee/cid) / POST | GET: bất kỳ (auto filter của mình nếu < MANAGER); POST: MEDIA_BUYER+ |
| `/api/tasks/[id]` | PUT / DELETE | PUT: owner hoặc MANAGER+; DELETE: MANAGER+ |
| `/api/goals` | GET (filter period) / POST (upsert) | GET: bất kỳ, POST: MANAGER+ |
| `/api/goals/[id]` | DELETE | MANAGER+ |

## Attendance + Payroll (Phase 13)

### Attendance `/attendance`
- Mỗi user click **Check-in** lúc bắt đầu ngày → tạo `AttendanceRecord` với `checkInAt = now`. Auto đánh `LATE` nếu sau 9:00.
- Click **Check-out** cuối ngày → ghi `checkOutAt` + auto compute `hoursWorked = (out - in) / 3600 * 100ms`.
- 7 stat cards: Tổng giờ + 6 status (PRESENT/LATE/ABSENT/HALF_DAY/LEAVE/HOLIDAY).
- Month + employee filter. MANAGER+ thấy toàn team.
- MANAGER+ thêm record thủ công cho nhân sự khác (mark ABSENT/LEAVE/HOLIDAY) + inline edit status.
- Audit `ATTENDANCE.CHECKIN/CHECKOUT/MANUAL/UPDATE/DELETE`.

### Payroll `/payroll`
- Period selector YYYY-MM.
- **Compute payroll** (MANAGER+) — `lib/payroll.ts::computePayrollForPeriod()`:
  - Loop mọi employee ACTIVE, sum `hoursWorked` từ attendance trong period.
  - `expectedHours = workingDaysInMonth × 8h` (skip thứ 7 + chủ nhật).
  - `MONTHLY`: `totalPay = baseSalary × min(1, worked/expected)`.
  - `HOURLY`: `totalPay = workedHours × hourlyRate`.
  - `COMMISSION`: tạm `baseSalary` (sau này gắn commission từ KPI).
  - Upsert `(employeeId, period)` — skip nếu đã PAID, refresh DRAFT/APPROVED giữ nguyên bonus/deduction.
- Workflow status: **DRAFT → APPROVED** (MANAGER+) → **PAID** (ADMIN+).
- Inline edit bonus + deduction trên DRAFT/APPROVED — total tự re-compute.
- 4 stat cards: Tổng chi trả + count theo 3 status. Currency lấy theo employee.
- Audit `PAYROLL.COMPUTE/UPDATE`.

### Schema Phase 13 (+2 model)

```prisma
Employee  +salaryType (MONTHLY/HOURLY/COMMISSION) +baseSalary +hourlyRate +currency
AttendanceRecord  (employeeId, date) unique  | checkInAt, checkOutAt, hoursWorked, status
Payroll  (employeeId, period) unique  | salaryType, baseSalary, workedHours, expectedHours,
                                        hourlyRate, bonus, deduction, totalPay, status, approvedBy, paidBy
```

### Endpoint Phase 13

| Endpoint | Method | Role |
|---|---|---|
| `/api/attendance/checkin` | POST | Bất kỳ (cần employeeId trên session) |
| `/api/attendance/checkout` | POST | Bất kỳ |
| `/api/attendance` | GET (filter month/employee) / POST (manual upsert) | GET: bất kỳ, POST: MANAGER+ |
| `/api/attendance/[id]` | PUT / DELETE | MANAGER+ |
| `/api/payroll` | GET (filter period) | Bất kỳ (filter của mình nếu < MANAGER) |
| `/api/payroll/compute` | POST `{period}` | MANAGER+ |
| `/api/payroll/[id]` | PUT (bonus/deduction/status/note) | MANAGER+; PAID chỉ ADMIN+ |

## Departments + Sidebar accordion + Dashboard comparison (Phase 14)

Phase 14 áp dụng 3 idea học từ Pancake UI screenshots trong `resource/UI/`:

### Departments / Bộ phận `/departments`
Theo `Phân Quyền.txt`: gom nhân viên cùng vai trò thành 1 dept, set role default chung. Khi assign employee vào dept, role default lấy từ dept (employee có thể override individual role).

- `Department` model: id, code (unique), name (unique), description, roleDefault (1 trong 5 role), status.
- Employee thêm `departmentId` nullable → có thể bỏ gán bất kỳ lúc nào.
- `/departments` CRUD page (ADMIN+), `/employees` thêm dropdown Dept ở cả form tạo + inline edit.
- Audit `DEPARTMENT.CREATE/UPDATE/DELETE`.

### Sidebar accordion (5 cluster)
Sidebar cũ 14 tab list flat → group thành **4 cluster** (3 ai cũng thấy + 1 admin-only):
- **Quản lý Ads**: Dashboard / Accounts / Campaigns / Alerts / Projects
- **Nhân sự**: Employees / Departments / Tasks / Attendance / KPI / Payroll
- **Tools**: Import JSON / Extension Guide
- **Quản trị** (ADMIN+): Telegram / Users / Audit log

Mỗi section có header collapsible (state persist `localStorage.lp-sidebar`). Click tên section → toggle expand. Section có tab active luôn auto-expand.

### Dashboard comparison mode `/dashboard?range=7d&compare=1`
Pancake style "So sánh với kỳ trước":
- Range selector: 7 / 14 / 30 / 90 ngày (default 7d).
- Toggle "So sánh với kỳ trước" → query thêm `metricsPrev` cho cùng số ngày trước đó.
- Mọi stat card có delta % "↑ 12.3% vs trước" / "↓ 5.1% vs trước" (green/red theo direction). Avg CPC reverse color logic (CPC tăng = xấu = đỏ).
- TrendChart overlay **dashed line** kỳ trước trên cùng axis với solid line kỳ hiện tại.
- URL params persist → share link với cấu hình filter cụ thể.

### Schema Phase 14 (+1 model)

```prisma
Department  (code, name unique)  | roleDefault, status
Employee    +departmentId nullable
```

### Endpoint Phase 14

| Endpoint | Method | Role |
|---|---|---|
| `/api/departments` | GET / POST | GET bất kỳ, POST ADMIN+ |
| `/api/departments/[id]` | PUT / DELETE | ADMIN+ |

## Findings từ resource đã defer

| Idea | Nguồn | Decision |
|---|---|---|
| Granular permission matrix per-employee (checkbox tree) | Phân Quyền.txt | **Defer** — RBAC by role + Department đủ MVP, matrix là Phase 15+ |
| Settings hub grid layout | screenshot 212758 | **Defer** — chưa đủ setting để cần hub |
| Per-hour activity bar chart today | screenshot 212512 | **Defer** — extension chưa ship per-hour data |
| Quick filter tabs với count badges | screenshot 212634 | **Defer** — đã có search + filter form trên /accounts |
| Multi-source breakdown (Online/Offline) | screenshot 212512 | **Defer** — chờ có network breakdown từ RPC |
| Configurable dashboard widgets ("Thêm biểu đồ") | screenshot 212725 | **Defer** — quá lớn, cần widget framework |

`resource/Google Ads Editor/` chỉ là Qt6 launcher binaries của Google's desktop app — không code để khai thác.

## AI analysis (Phase 15)

Phase 15 implement AI insight generation theo Master Prompt 4.10 cuối cùng:

### Architecture
- **Primary**: Anthropic Claude (`@anthropic-ai/sdk`). Default model `claude-opus-4-8` (cấu hình `ANTHROPIC_MODEL` env). Adaptive thinking off, structured JSON output qua `output_config.format`.
- **Fallback**: Gemini REST (`https://generativelanguage.googleapis.com/v1beta/models/<model>:generateContent`). Default `gemini-2.5-flash`.
- Claude lỗi (no-key, rate limit, network) → tự switch Gemini. Cả 2 fail → trả error.

### 4 loại insight
- **HEALTH** — đánh giá account health, status, billing risk
- **BUDGET** — recommendation tăng/giảm/giữ budget per campaign
- **ANOMALY** — detect bất thường trong spend/CTR/CPC vs 14 ngày qua
- **SUMMARY** — tóm tắt holistic 1 đoạn

### Context fed to AI
Mỗi insight pull từ `buildAccountContext(cid)`:
- Account meta (status, payment, balance, threshold, total spend, billing date, card)
- Top 10 campaigns theo cost (name/status/clicks/impr/CTR/CPC/cost/budget)
- 14 ngày metric aggregate (clicks/impr/cost per day)
- Open alerts cho CID đó

### Response schema (structured)
`{title (≤80), summary (≤200), details (≤1500), recommendation (≤600), severity: INFO|WATCH|ACTION|URGENT}` — validate strict schema qua `INSIGHT_SCHEMA` (json_schema cho Claude, responseSchema cho Gemini).

### Endpoint Phase 15

| Endpoint | Method | Role |
|---|---|---|
| `/api/ai/analyze/[cid]` | POST `{kind: HEALTH\|BUDGET\|ANOMALY\|SUMMARY}` | MEDIA_BUYER+ |
| `/api/ai/insights?cid=&kind=` | GET (filter, top 50) | Bất kỳ (auto filter visible CIDs) |
| `/api/ai/insights/[id]` | DELETE | MANAGER+ |

### UI

- **Account detail** (`/accounts/[cid]`) thêm panel `AiInsightPanel` — 4 nút Health/Budget/Anomaly/Summary, history list collapsible.
- **/ai** page tổng hợp insight cross-account, filter theo kind. Click card → đi tới account detail.
- Sidebar **Quản lý Ads** thêm "AI insights" tab.

### Severity badge

INFO (gray), WATCH (orange `#fff7ed/#9a3412`), ACTION (red), URGENT (deep red).

### Schema Phase 15 (+1 model)

```prisma
AiInsight  (cid, kind) | title, summary, details, recommendation,
                         severity, provider (claude|gemini), model,
                         tokensIn, tokensOut, promptHash, createdById
```

### Setup `.env`

```
ANTHROPIC_API_KEY="sk-ant-..."
ANTHROPIC_MODEL="claude-opus-4-8"          # hoặc claude-haiku-4-5 cho cost
GEMINI_API_KEY=""                           # optional, fallback
GEMINI_MODEL="gemini-2.5-flash"
```

Không có Anthropic key → API trả 400 "AI provider chưa cấu hình". Có Anthropic, không có Gemini → mất fallback nhưng vẫn chạy được.

## Gamification (Phase 16)

XP, level, badge — tự compute từ existing data + manual award + auto-rule.

### XP formula
- Task DONE: **+10 XP** mỗi cái
- Task DONE đúng hạn (completedAt ≤ dueDate): **+5 XP** bonus
- Goal achieved: **+30 XP** mỗi cái
- Attendance ngày PRESENT/LATE: **+5 XP** mỗi ngày
- Task overdue (chưa DONE + quá due): **−5 XP** mỗi cái
- Manual XP grant (`/api/gamification/xp`): cộng/trừ trực tiếp
- Badge earned: cộng theo `badge.points`

### Level ladder
`[0, 100, 300, 600, 1000, 1500, 2100, 2800, 3600, 4500, 5500, 7000, 9000, 12000, 16000, 22000]` → Lv 1 đến Lv 16. Lv ≥ 5 hiển thị màu xanh, Lv ≥ 3 đen.

### Default badges (seed 1 lần)
8 badge sẵn — bấm **Seed 8 default badges** trên `/gamification` tab Badges:

| Badge | Icon | Points | Rarity | Auto-rule |
|---|---|---|---|---|
| First Task | 🌱 | 10 | COMMON | (manual) |
| Task Apprentice | ✨ | 30 | COMMON | tasks≥10 |
| Task Veteran | ⚔️ | 100 | RARE | tasks≥50 |
| Task Master | 👑 | 250 | EPIC | tasks≥100 |
| Goal Hunter | 🎯 | 50 | RARE | goals≥1 |
| Steady Hands | 🕐 | 50 | COMMON | attendance≥20 |
| Top Performer | 🏆 | 200 | LEGENDARY | (manual) |
| Zero Overdue | 🛡️ | 100 | EPIC | (manual) |

### Endpoint Phase 16

| Endpoint | Method | Role |
|---|---|---|
| `/api/gamification/leaderboard` | GET | Bất kỳ |
| `/api/badges` | GET / POST | GET bất kỳ; POST ADMIN+ (có `{seed: true}` để seed defaults) |
| `/api/badges/[id]` | DELETE | ADMIN+ |
| `/api/gamification/award` | POST `{employeeId, badgeId, note?}` hoặc `{employeeId, mode:'auto'}` | MANAGER+ |
| `/api/gamification/xp` | POST `{employeeId, points, reason?}` | MANAGER+ |

### UI `/gamification`
3 tab: **Leaderboard** (rank + badge gallery + XP breakdown), **Badge catalog** (grid 3-col + Seed button), **Award / Auto-eval** (form trao thủ công + chạy auto-rule + grant XP).

## Granular permission matrix (Phase 17)

Theo Pancake UI `resource/UI/Phân Quyền.txt`: override role mặc định cho từng employee hoặc cả department. **Personal &gt; Department &gt; Role** ưu tiên giảm dần.

### Permission catalog (30+ keys)
`lib/permissions-matrix.ts` `PERMISSION_CATALOG` định nghĩa per-group:
- **ACCOUNTS**: view, edit, delete, spend_view, assign
- **CAMPAIGNS**: view, create, budget_edit
- **ALERTS**: view, ack, resolve, run_scan
- **AI**: generate, delete
- **HR**: tasks.view/create/assign, employees.view/edit/delete, departments.manage, attendance.manual
- **FINANCE**: payroll_view/edit/approve/pay
- **ADMIN**: users, telegram, audit, permissions, badges
- **EXTENSION**: import

Auto-seed lần đầu khi vào `/permissions` hoặc gọi `POST /api/permissions` (ADMIN+).

### Resolution logic
`resolvePermissionsForEmployee(employeeId)` return map `{[key]: {granted, source: ROLE|DEPARTMENT|PERSONAL}}`:
1. Bắt đầu với `ROLE_DEFAULTS[employee.role]` (5 role mặc định khác nhau)
2. Apply department overrides (nếu employee thuộc department)
3. Apply personal overrides (highest priority)

Override 3 trạng thái: **ALLOW** / **DENY** / **inherit** (xoá override). Click 1 lần cycle qua 3 trạng thái.

### Schema Phase 17 (+3 model)

```prisma
Permission             (key unique, group, label, description, weight)
EmployeePermission     (employeeId, permissionKey) unique  | granted
DepartmentPermission   (departmentId, permissionKey) unique | granted
```

### Endpoint Phase 17

| Endpoint | Method | Role |
|---|---|---|
| `/api/permissions` | GET (catalog) / POST (seed) | GET bất kỳ; POST ADMIN+ |
| `/api/employees/[id]/permissions` | GET (resolved) / PUT (overrides) | ADMIN+ for PUT |
| `/api/departments/[id]/permissions` | GET / PUT | ADMIN+ for PUT |

### UI `/permissions` (ADMIN+)
Toggle `Per employee` ↔ `Per department`, chọn target → matrix table grouped theo category. Mỗi row hiện: permission label + key + mô tả + button override (3-state) + cột "Hiệu lực" hiện granted/denied + nguồn (role/department/personal).

Save chỉ push lên server các permission thực sự thay đổi (`pending`). Source tag giúp debug khi resolve không như mong đợi.

## Plan Master Prompt 4.10 — hoàn tất

| Module | Phase | Status |
|---|---|---|
| Tasks / KPI / Manager Goals | 12 | ✓ Done |
| Attendance / Payroll | 13 | ✓ Done |
| Departments / Dashboard comparison | 14 | ✓ Done |
| AI analysis (Claude/Gemini) | 15 | ✓ Done |
| **Gamification phân cấp** | **16** | **✓ Done** |
| **Granular permission matrix per-employee** | **17** | **✓ Done** |

🎉 Hoàn tất toàn bộ Master Prompt — Lucky CRM webapp giờ có **20 model + 100+ file source + 18 phase**.

## Bulk operations + CSV export + Settings hub (Phase 19)

### CSV export universal
- [lib/csv.ts](src/lib/csv.ts) helper — `buildCsv(rows, columns)` + `csvResponse(stem, body)` với BOM `﻿` cho Excel.
- 5 endpoint export: `/api/export/accounts` (visible filter, query params persist), `/api/export/campaigns`, `/api/export/employees` (MANAGER+), `/api/export/alerts` (visible CID), `/api/export/audit-log` (ADMIN+, max 5K dòng).
- Filename auto stamp `accounts-2026-06-29-10-30-15.csv`. Audit log `EXPORT.ACCOUNTS / CAMPAIGNS / ...` ghi count + filters.
- UI: nút **⬇ Export CSV** trên header mỗi page. `/accounts` export tôn trọng query string filter hiện tại.

### Bulk operations `/accounts`
- API [POST /api/accounts/bulk](src/app/api/accounts/bulk/route.ts) `{cids: [], action: 'assign-project|assign-employee|set-note|recompute-status|delete', value}`.
- Server-side check: `visibleAccountsFilter` → skip CID ngoài quyền, trả `{affected, skipped}`. Audit `ACCOUNT.BULK_*`.
- UI [AccountsTableClient.tsx](src/app/(dash)/accounts/AccountsTableClient.tsx):
  - Checkbox column + select all header.
  - Floating action bar hiện khi ≥1 row chọn, 5 actions: assign project / employee / set note (prompt) / recompute status / delete (ADMIN+, confirm).
  - Selected row highlighted nền `--surface`. Counter "N đã chọn" + nút Huỷ chọn.
  - Action chỉ enable khi đã pick value tương ứng.

### Settings hub `/settings`
- Landing grid 6 group (Tổ chức / Quyền & user / Workflow / Quan sát / Tích hợp / Audit & vận hành) × 3 cột.
- Mỗi card có icon emoji + label + description + filter theo role (`canSee()`).
- Layout Pancake-style — concentrate 17 page vào 1 view duy nhất.

### Endpoint Phase 19

| Endpoint | Method | Role |
|---|---|---|
| `/api/export/accounts?q=&status=&...` | GET | Bất kỳ (filter visible) |
| `/api/export/campaigns` | GET | Bất kỳ (filter visible) |
| `/api/export/employees` | GET | MANAGER+ |
| `/api/export/alerts` | GET | Bất kỳ (filter visible) |
| `/api/export/audit-log?action=&userEmail=` | GET | ADMIN+ |
| `/api/accounts/bulk` | POST `{cids, action, value}` | MEDIA_BUYER+ (DELETE: ADMIN+) |

Phase 19 hoàn tất — Lucky CRM giờ là **production-grade SaaS dashboard** đầy đủ.

## In-app notifications + Email (Phase 20)

### Multi-channel alert delivery
Khi alert engine tạo OPEN alert mới (qua `evaluateAccount` / `evaluateAllAccountsForStaleness`), 3 kênh chạy song song:
1. **Telegram** (Phase 9) — gửi tới mọi config DEFAULT + PROJECT khớp.
2. **In-app notification** — record vào `Notification` cho user(s) liên quan.
3. **Email** (Phase 20 mới) — gửi tới user nếu `emailNotifications: true` + severity ≥ ACTION.

### Smart targeting
`notifyAlertCreated(alert)` resolve recipient theo CID:
- Account có `assignedEmployeeId` → user của employee đó.
- Project có `ownerEmployee` → user owner.
- Nếu không tìm được user, hoặc severity = URGENT → broadcast tất cả OWNER + ADMIN.

### Email provider
- [lib/email.ts](src/lib/email.ts) dùng **Resend** API (free tier 100 email/ngày, 3000/tháng).
- Template `buildAlertEmail()` — HTML responsive, severity badge màu, CTA "Mở trên Lucky CRM →".
- Gracefully no-op nếu `RESEND_API_KEY` không set.

### Bell icon + dropdown
- [NotificationBell.tsx](src/components/NotificationBell.tsx) ở header dashboard layout.
- Auto-poll unread mỗi 60s. Badge đỏ với count `99+`.
- Click → dropdown 360px hiển thị 8 notification chưa đọc gần nhất + "Xem tất cả".
- Click ra ngoài tự đóng (overlay backdrop).

### `/notifications` page
- Filter Chưa đọc / Tất cả.
- Mark all read / Send test / Toggle email opt-in (lưu `User.emailNotifications`).
- Mỗi notification: icon theo kind (🚨 ALERT, 💬 MENTION, 📊 REPORT, ℹ️ SYSTEM), severity badge, body, link, 📧 nếu email đã gửi.
- Per-row: Mark read / Xoá / Mở link.

### Schema Phase 20 (+1 model)

```prisma
User       +emailNotifications (default true)
Notification (userId, kind, severity, title, body, link, refType, refId, isRead, emailSent)
```

### Endpoint Phase 20

| Endpoint | Method | Role |
|---|---|---|
| `/api/notifications?unread=1` | GET | Bất kỳ (chỉ thấy của mình) |
| `/api/notifications/[id]` | POST `{isRead}` / DELETE | Bất kỳ (chỉ của mình) |
| `/api/notifications/mark-all-read` | POST | Bất kỳ |
| `/api/notifications/test` | POST | Bất kỳ |
| `/api/account/email-pref` | POST `{emailNotifications}` | Bất kỳ |

### Setup `.env`

```
RESEND_API_KEY="re_..."
RESEND_FROM="Lucky CRM <noreply@yourdomain.com>"
APP_BASE_URL="https://crm.yourdomain.com"
```

Không có `RESEND_API_KEY` → in-app notifications vẫn chạy bình thường, chỉ skip email (silent).

## Scheduled reports (Phase 21)

Auto gửi tổng hợp daily / weekly / monthly qua **Email + Telegram + In-app** theo cron tuỳ biến.

### Snapshot mỗi report
[buildSnapshot(kind)](src/lib/reports.ts) aggregate cho period (1d / 7d / 30d):
- **Accounts:** total + 4 bucket (OK/warning/issue/suspended)
- **Spend:** total + % delta vs kỳ trước (↑ đỏ tăng, ↓ xanh giảm)
- **Alerts:** open + resolved kỳ này
- **Top 5 spenders** (CID + tên + cost + currency, link tới account detail)
- **Top 5 open alerts** theo severity desc
- **Tasks quá hạn** (top 10, kèm assignee + dueDate)

### 2 template
- `renderEmailHtml()` — responsive HTML email, cards thống kê + tables, CTA "Mở Dashboard →".
- `renderTelegramText()` — HTML mode parse, ngắn gọn cho Telegram chat.

### Channels
Báo cáo support 3 kênh kết hợp:
- **Email** — qua Resend, gửi tới `userIds` + `extraEmails` (User opt-in `emailNotifications`).
- **Telegram** — qua existing telegram dispatcher, target specific `telegramConfigIds` hoặc fallback tất cả DEFAULT configs.
- **In-app** — record vào Notification kind=`REPORT` cho mỗi user trong recipients.

### Cron triggering
2 cách trigger:
1. **External scheduler gọi `POST /api/cron/reports`** với Bearer `CRON_TOKEN`:
   - GitHub Actions workflow `*/15 * * * *`
   - Cloudflare Worker Cron Trigger
   - fly.io scheduled machines
   - Docker sidecar `alpine + curl + crond`
2. **Manual "Run now"** trên UI cho test trước khi setup cron.

`runDueReports()` quét mọi report enabled, fire những cái `nextDueAt <= now`, tự compute `nextDueAt` cho lần tiếp theo. `computeNextDue(cron)` parser cron đơn giản (5 field, `*` hoặc int — đủ cho daily/weekly/monthly).

### Schema Phase 21 (+2 model)

```prisma
ScheduledReport (name, kind, cron, channels JSON, recipients JSON, enabled,
                 lastRunAt, lastRunStatus, lastRunError, nextDueAt, createdById)
ReportRun        (reportId, reportName, kind, status, durationMs,
                  emailsSent, telegramSent, inappSent, errorMessage, htmlPreview)
```

### Endpoint Phase 21

| Endpoint | Method | Role |
|---|---|---|
| `/api/reports` | GET / POST | GET bất kỳ, POST ADMIN+ |
| `/api/reports/[id]` | PUT / DELETE | ADMIN+ |
| `/api/reports/[id]/run` | POST | MANAGER+ |
| `/api/reports/preview?kind=&name=&format=html` | GET | Bất kỳ (preview snapshot) |
| `/api/cron/reports` | GET / POST | Cron Bearer token only |

### UI `/reports` (ADMIN+)
3 tab: **Reports** (list + Run now + Enable/Disable + Xoá), **Thêm report** (form: name + kind dropdown + cron expression + channel checkboxes + user multi-select + extra emails + Telegram configs), **Recent runs** (20 lần chạy gần nhất với status/duration/sent counts/error).

Header có nút **👁 Preview daily HTML** mở snapshot ngay trong browser để xem template trước khi gửi.

### Setup `.env`

```
CRON_TOKEN="cron-secret-32-chars-random"
```

### Example GitHub Actions cron

```yaml
# .github/workflows/cron-reports.yml
on:
  schedule: [{ cron: '*/15 * * * *' }]
jobs:
  fire:
    runs-on: ubuntu-latest
    steps:
      - run: |
          curl -fsS -X POST https://crm.example.com/api/cron/reports \
            -H "Authorization: Bearer ${{ secrets.CRON_TOKEN }}"
```

Lucky CRM giờ là **enterprise-grade SaaS** đầy đủ với multi-channel scheduled reports.

## Realtime SSE + Per-CID charts (Phase 22)

Dashboard sống — không cần F5 — và mỗi CID có 4 chart trực quan.

### Event bus + SSE
- [lib/event-bus.ts](src/lib/event-bus.ts) — typed in-memory `EventEmitter` lưu trên `globalThis` (sống qua Next dev hot-reload). Single-instance OK; multi-instance cần broker (Redis pub/sub / Postgres NOTIFY) — sẽ refactor ở Phase 25 nếu cần horizontal scale.
- 4 loại event:
  - `notification` — emit khi `notifyUser()` chạy, user-scoped (chỉ user đích nhận)
  - `sync-received` — emit khi extension POST sync xong 1 CID
  - `alert-created` — emit khi alert engine tạo OPEN alert mới
  - `cycle-progress` — reserved cho extension cycler future hook
- [/api/events/stream](src/app/api/events/stream/route.ts) SSE endpoint:
  - Auth qua session cookie (`requireSession`)
  - Heartbeat 25s ping giữ connection alive qua proxy/timeout
  - User-scoped notification filter (chỉ deliver event nếu `userId === session.sub`)
  - `Content-Type: text/event-stream` + `X-Accel-Buffering: no` cho Caddy/nginx flush ngay

### Client hook + Live indicator
- [useEventStream.ts](src/components/useEventStream.ts) — React hook wrap `EventSource` với exponential backoff reconnect (1s → 2s → 4s → … cap 30s), tự cleanup khi unmount.
- [LiveIndicator.tsx](src/components/LiveIndicator.tsx) ở header dashboard layout: chấm xanh pulse animation + counter "N events · HH:MM:SS" tăng theo `sync-received` / `alert-created`. Click → `router.refresh()` lấy dữ liệu mới.
- [NotificationBell.tsx](src/components/NotificationBell.tsx) refactor: bỏ polling 60s, dùng SSE. Khi `notification` event tới → bell pulse scale 1.15× + auto refresh count.

### Per-CID detail charts
[CidCharts.tsx](src/components/CidCharts.tsx) 4 chart (Recharts):
1. **Spend 30 ngày** — area chart `cost` over time với gradient xanh.
2. **Clicks vs Impressions** — multi-line chart so sánh, clicks đen, impressions đỏ.
3. **Billing history** — 3 line (Balance xanh / Threshold đen dashed / Total spend đỏ) từ tối đa 24 `BillingSnapshot` gần nhất.
4. **Top 10 campaign theo cost** — horizontal bar chart.

Tất cả tích hợp vào `/accounts/[cid]` page — 2-col grid responsive, đặt ngay dưới stat cards.

### Endpoint Phase 22

| Endpoint | Method | Role |
|---|---|---|
| `/api/events/stream` | GET (SSE) | Session cookie auth |

Lucky CRM giờ phản hồi **live** khi extension đẩy data — feel giống Pancake / Linear / Notion. Tổng cộng **22 phase, 150+ file source**.

## Command palette + Docker cron sidecar (Phase 23)

### Cmd+K / Ctrl+K global search
[CommandPalette.tsx](src/components/CommandPalette.tsx) — modal search giống Linear / GitHub / Notion:
- Trigger: **Ctrl+K** (Windows) / **Cmd+K** (Mac) từ bất cứ page nào. ESC đóng.
- Header dashboard có nút Search kèm hint keyboard.
- Search box với debounce 150ms + spinner khi loading.
- Kết quả grouped theo 7 category (Pages / Accounts / Campaigns / Employees / Projects / Tasks / Alerts) với icon + label + sub-text.
- Keyboard: ↑↓ navigate, Enter chọn, ESC đóng. Hover cũng update active.
- Footer đếm số kết quả + hint keyboard shortcuts.

### Search API `/api/search?q=`
- Respect visible CID filter (MEDIA_BUYER chỉ thấy CID gán cho mình).
- Employee category chỉ hiện cho MANAGER+.
- Task category cho MEDIA_BUYER chỉ hiện task của mình.
- Pages catalog 21 route + 7 database entities (accounts / campaigns / employees / projects / tasks / alerts).
- Top-N per group (accounts 8, campaigns 6, employees 6, tasks 6, projects/alerts 4, pages 5).

### Docker cron sidecar (đóng vòng Phase 21)
[docker-compose.yml](../docker-compose.yml) thêm service `cron`:
- Alpine image cực nhẹ + `curl`.
- Poll loop mỗi `CRON_INTERVAL_MINUTES` (default 5).
- Tự POST tới `webapp:3000/api/cron/reports` với Bearer `CRON_TOKEN`.
- Log kết quả: `cron ok · ran=N` hoặc `cron FAIL status=xxx body=...`.
- Không cần external scheduler (GitHub Actions / Cloudflare) — sẵn trong docker stack.

### Endpoint Phase 23

| Endpoint | Method | Role |
|---|---|---|
| `/api/search?q=` | GET | Bất kỳ (auto-filter theo visible scope) |

Tổng cộng **23 phase, 155+ file source**. Cmd+K biến navigation từ scroll sidebar → 1 shortcut → gõ → Enter.

## API keys + Public API v1 + Outgoing webhooks (Phase 24)

Biến Lucky CRM thành integration platform mở — external service có thể pull data + nhận event.

### API keys (Bearer auth cho `/api/v1/*`)
- [lib/api-keys.ts](src/lib/api-keys.ts) — `generateApiKey()` sinh `lp_live_<32-char>`, prefix (8 chars) lưu plaintext để user recognize, full key hash SHA-256 vào DB (không recoverable).
- [lib/api-auth.ts](src/lib/api-auth.ts) — `requireApiKey(req, scope)` middleware verify + scope check + auto touch `lastUsedAt/lastUsedIp`.
- 8 scope: `accounts:read`, `accounts:write`, `campaigns:read`, `alerts:read`, `alerts:write`, `notifications:read`, `webhooks:manage`, `*` (wildcard = full access).
- Revoke ngay lập tức → integration nhận 401 lần request tiếp.
- Expires in days optional (max never).

### Public API v1
| Endpoint | Method | Scope |
|---|---|---|
| `/api/v1/health` | GET | `accounts:read` (auth test) |
| `/api/v1/accounts?status=&project=&limit=&offset=` | GET | `accounts:read` |
| `/api/v1/accounts/[cid]` | GET (detail + campaigns + billing history) | `accounts:read` |
| `/api/v1/campaigns?cid=&limit=&offset=` | GET | `campaigns:read` |
| `/api/v1/alerts?status=` | GET | `alerts:read` |
| `/api/v1/alerts` | POST `{type, severity, title, message, relatedCid}` | `alerts:write` |

Ví dụ:
```sh
curl -H "Authorization: Bearer lp_live_YOUR_KEY" \
  https://crm.example.com/api/v1/accounts?status=PAYMENT_DUE_SOON&limit=20
```

### Outgoing webhooks với HMAC signature
- [lib/webhooks.ts](src/lib/webhooks.ts) — 4 event subscribable: `alert-created`, `sync-received`, `notification`, `cycle-progress`.
- Retry **3 lần** exponential backoff `1s → 5s → 30s`, timeout 10s per attempt.
- HMAC-SHA256 signature ở header `X-Lucky-Signature: t=<unix>,v1=<hex>` — verify được chống replay attack.
- Header `X-Lucky-Event` + `X-Lucky-Timestamp`.
- Payload: `{event, data, timestamp}`.
- Test button ngay trên UI — deliver mock payload để verify endpoint work.
- Delivery log 30 lần gần nhất per webhook: status/HTTP code/attempts/error/response body.

Verify HMAC ở server nhận:
```js
import { createHmac } from 'crypto';
const sigHeader = headers['x-lucky-signature'];  // "t=<ts>,v1=<hex>"
const timestamp = Number(headers['x-lucky-timestamp']);
const [_, sig] = sigHeader.match(/v1=([0-9a-f]+)/) || [];
const expected = createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
if (sig !== expected) throw new Error('bad signature');
if (Math.abs(Date.now()/1000 - timestamp) > 300) throw new Error('replay');
```

### Auto-boot listener
[lib/webhook-boot.ts](src/lib/webhook-boot.ts) import vào root `layout.tsx` → attach subscriber vào event bus 1 lần / process. Khi có event `alert-created`/`sync-received`/... → dispatcher tự fetch webhooks active có subscribed → POST song song.

### Schema Phase 24 (+3 model)

```prisma
ApiKey           (prefix unique, hash unique, scopes JSON, status ACTIVE|REVOKED,
                  lastUsedAt, lastUsedIp, expiresAt)
Webhook          (name, url, secret, events JSON, active,
                  lastDeliveryAt, lastStatus, totalSent, totalFailed)
WebhookDelivery  (webhookId, event, payload, status, httpStatus, attempts,
                  responseBody, errorMessage, deliveredAt)
```

### Endpoint Phase 24

| Endpoint | Method | Role |
|---|---|---|
| `/api/api-keys` | GET / POST | ADMIN+ |
| `/api/api-keys/[id]` | DELETE (revoke) | ADMIN+ |
| `/api/webhooks` | GET / POST | ADMIN+ |
| `/api/webhooks/[id]` | GET (with deliveries) / PUT / DELETE | ADMIN+ |
| `/api/webhooks/[id]/test` | POST | ADMIN+ |

### UI Phase 24
- [/api-keys](src/app/(dash)/api-keys/page.tsx) — form tạo key + scope checkboxes + expires field. Reveal box hiển thị key 1 lần với Copy button (sau đó vĩnh viễn ẩn). Table: name/prefix/scopes/status/last used/expires/actions Revoke.
- [/webhooks](src/app/(dash)/webhooks/page.tsx) — form thêm webhook + event subscribe checkboxes. Reveal box hiện secret 1 lần. Table: totalSent/totalFailed counters, Test / Enable / Disable / Xoá per row. Recent deliveries table 30 gần nhất. Code sample verify HMAC bằng Node.

Sidebar admin cluster thêm 2 tab: **API keys** + **Webhooks**.

Tổng cộng **24 phase, ~160 file source**. Lucky CRM giờ là **platform mở với public API + webhooks** giống Stripe / GitHub / Linear.

## 2FA/TOTP + login history + brute-force lockout (Phase 25)

Security hardening theo Master Prompt mục 10.

### TOTP RFC 6238 (không dependency ngoài Node crypto built-in)
[lib/totp.ts](src/lib/totp.ts):
- `generateSecretBase32(20)` — 160 bit random, base32 encode manual.
- `totpAt(secret, when)` — HMAC-SHA1 counter theo 30s step, dynamic truncation → 6 digit.
- `verifyTotp(secret, token, window=1)` — check ±1 step (chấp nhận clock drift ±30s).
- `otpauthUrl(secret, email)` — chuẩn `otpauth://totp/Lucky%20CRM:email?secret=...&issuer=Lucky%20CRM`.
- `encryptSecret / decryptSecret` — AES-256-GCM với key derived từ `AUTH_SECRET`, encrypted at rest.
- `generateBackupCodes(10)` — 10 code `XXXX-XXXX` hex, hash SHA-256 lưu DB, plain hiện 1 lần.
- `verifyBackupCode` — consume-on-use, remaining list update DB.

### Brute-force lockout
[lib/login-history.ts](src/lib/login-history.ts):
- Ghi mọi login attempt: email/ip/userAgent/success/reason.
- Lockout: **5 fail/email** hoặc **15 fail/ip** trong 15 phút → khoá 15 phút.
- Response `429 {error: "account-locked", retryAfterMin: 15}`.

### Login flow 2-step khi 2FA bật
1. `POST /api/auth/login {email, password}` → nếu `totpEnabled` → set cookie `lucky_2fa` (5 phút) → response `{twoFactorRequired: true}`.
2. Client chuyển step 2FA → `POST /api/auth/verify-2fa {code}` hoặc `{backupCode}` → clear challenge + set `lucky_session`.
3. Backup code consume-on-use, alert user còn N codes.

### `/security` page
- Status card: enabled/disabled, enabled at, backup codes remaining `N/10`.
- Setup: click Bật 2FA → QR (qrserver.com API) + secret + otpauth URL → nhập 6-digit code → verify → reveal 10 backup codes 1 lần.
- Regen backup: nhập password → 10 code mới, cũ vô hiệu.
- Disable 2FA: nhập password → confirm.
- Login history table 20 attempts gần nhất.

### Schema Phase 25 (+4 field User, +1 model)
```prisma
User (+ totpSecret String?    // AES-256-GCM encrypted base32
      + totpEnabled Boolean
      + totpBackupCodes String? // JSON array SHA-256 hashed
      + totpEnabledAt DateTime?)

LoginAttempt (email, ip, userAgent, success, reason, createdAt)
```

### Endpoint Phase 25

| Endpoint | Method | Auth |
|---|---|---|
| `/api/2fa/setup` | POST | Session |
| `/api/2fa/enable` | POST `{code}` | Session |
| `/api/2fa/disable` | POST `{password}` | Session |
| `/api/2fa/regenerate-backup` | POST `{password}` | Session |
| `/api/auth/verify-2fa` | POST `{code}` or `{backupCode}` | Challenge cookie |

### Env mới
`AUTH_SECRET` — 32+ char random để derive AES-256-GCM encryption key cho TOTP secret at-rest. Sinh: `openssl rand -base64 32`.

Tổng cộng **25 phase, ~178 file source**. Lucky CRM đã đạt standard security enterprise SaaS.

## Mobile responsive — drawer sidebar + touch tables (Phase 26)

CRM giờ dùng được trên phone / tablet ngoài giờ, không chỉ desktop.

### Breakpoint: 767px
- **≥768px (tablet/desktop)**: layout cũ — fixed sidebar 240px + main content.
- **<768px (phone)**: sidebar collapse thành drawer, hamburger ☰ nổi góc trái-trên, backdrop tối overlay khi mở.

### Drawer sidebar
[Sidebar.tsx](src/components/Sidebar.tsx):
- Client component với `mobileOpen` state.
- Nút ☰ (class `.lp-hamburger`) chỉ hiển thị `<768px`, position fixed top-10 left-10 z-40.
- Sidebar `.lp-sidebar` mặc định `transform: translateX(-100%)`, khi `.open` → `translateX(0)` với transition 220ms.
- Nút ✕ trong drawer header để đóng.
- Auto-close khi pathname đổi (chọn menu → drawer đóng).
- `document.body.style.overflow = hidden` khi drawer mở (chống scroll dưới).

### Touch tables
- CSS class `.lp-table-wrap` — `overflow-x: auto; -webkit-overflow-scrolling: touch`. Tables có `min-width: 640px` để không co dính cột.
- Trên mobile, padding cell giảm `12px → 8px 10px`, font size `13px → 12px`.
- `@media (hover: none)` — bỏ hover state, chỉ giữ active state (touch feel).

### Larger tap targets
- Input/select/button `min-height: 40px` trên mobile (từ 36px).
- Nav link padding `8px` (từ 6px).

### Auto-stack grids
CSS override: `.grid-cols-2/3/4` và `.lg:grid-cols-2/3/4` tất cả biến thành 1 column dưới 768px — dashboard stat cards, detail chart grids stack dọc thay vì side-by-side.

### Overlays responsive
- CommandPalette: width `calc(100vw - 16px)` full-screen padding trên mobile, `max-width: 640px`.
- NotificationBell dropdown: width `min(360px, calc(100vw - 20px))` — auto shrink không tràn.

### Layout adjustments
[dash/layout.tsx](src/app/(dash)/layout.tsx):
- Header: `padding-left: max(56px, 1rem)` — chừa chỗ cho hamburger button trên mobile.
- Content: `p-4 md:p-8` (16px → 32px scale).
- Header gap: `gap-2 md:gap-3`.
- Main `minWidth: 0` — chống ép flex tràn.

### Verify checklist (Chrome DevTools device mode)
- ✅ iPhone SE (375px): drawer works, hamburger visible, no horizontal overflow.
- ✅ iPad Mini (768px): sidebar hiện, drawer ẩn (breakpoint boundary).
- ✅ Tables scroll ngang mượt bằng finger.
- ✅ CommandPalette full-width, gõ được từ mobile keyboard.
- ✅ NotificationBell dropdown không tràn viewport.
- ✅ Dashboard grid stack 1 col dưới 768px.

Tổng cộng **26 phase, ~180 file source**. Lucky CRM giờ dùng được từ phone/tablet cho manager ngoài giờ / on-the-go.

## Customizable dashboard widgets (Phase 27)

Dashboard giờ tuỳ biến per-user — mỗi user tự chọn widget nào hiện và thứ tự.

### Widget catalog — 12 widget pre-built
[lib/widgets.ts](src/lib/widgets.ts) — registry với id/title/description/category/size:

| ID | Category | Size | Nội dung |
|---|---|---|---|
| `stat-accounts` | stat | sm | Tổng CID + breakdown active/paused/payment issue |
| `stat-alerts-open` | stat | sm | Đếm alert OPEN + breakdown theo severity |
| `stat-spend-today` | stat | sm | Cost + clicks + impressions hôm nay |
| `stat-active-campaigns` | stat | sm | Campaign ENABLED / total |
| `stat-devices-online` | stat | sm | Extension device active 24h qua |
| `chart-spend-7d` | chart | lg | Area chart cost 7 ngày qua |
| `chart-alerts-severity` | chart | md | Bar chart alerts theo severity |
| `list-top-spenders` | list | md | Top 5 CID chi tiêu 30d |
| `list-recent-alerts` | list | md | 10 alert mới nhất với link tới CID |
| `list-my-tasks` | list | md | Task OPEN của user (theo employeeId) |
| `list-overdue-tasks` | list | md | Task quá hạn toàn tổ chức |
| `list-recent-syncs` | list | md | 10 sync log gần nhất từ extension |

Size CSS grid mapping: `sm` = 1 col, `md` = 2 col (768px+), `lg` = 3 col (1024px+), `xl` = 4 col.

### Per-user layout persist
- Schema: `User.dashboardLayout` — JSON array of widget IDs in display order (nullable, dùng DEFAULT_LAYOUT nếu null).
- `parseLayout(raw)` — safely parse + validate against catalog IDs → drop unknown → fallback DEFAULT nếu empty.
- DEFAULT_LAYOUT: 4 stat card + 2 chart + 2 list (8 widget). New user thấy layout này ngay.

### Data fetching pipeline
[lib/widget-data.ts](src/lib/widget-data.ts) `fetchWidgetData(widgetId, session)`:
- Server component `dashboard/page.tsx` chỉ fetch data cho widget nào đang enabled (Promise.all song song).
- Skip widget với data `null` (vd `list-my-tasks` cho user không có employeeId).
- Zero waste: widget disabled → không query DB.

### Editor mode
[DashboardGrid.tsx](src/app/(dash)/dashboard/DashboardGrid.tsx) client component:
- Nút **⚙ Chỉnh sửa** → enter edit mode với dashed outline mỗi widget, hiện 3 button ↑ ↓ ✕.
- Move up/down: swap trong array + PUT `/api/user/dashboard-layout` → refresh server data.
- Remove: filter out ID + PUT + refresh.
- **+ Thêm widget** button → modal picker hiện widget khả dụng (chưa có trong layout), group theo category, click → add cuối list + PUT + refresh.
- **Reset default** button → DELETE `/api/user/dashboard-layout` → clear field → dùng DEFAULT_LAYOUT lại.
- **Xong** button → exit edit mode (không cần save vì save tức thời sau mỗi action).

### API Phase 27

| Endpoint | Method | Behavior |
|---|---|---|
| `/api/user/dashboard-layout` | GET | Return `{layout, catalog}` |
| `/api/user/dashboard-layout` | PUT `{layout: string[]}` | Validate IDs against catalog, persist |
| `/api/user/dashboard-layout` | DELETE | Set null → fallback DEFAULT |

### Verify checklist
- ✅ New user login → dashboard hiện 8 widget default.
- ✅ Click ⚙ Chỉnh sửa → dashed outline, 3 button per widget.
- ✅ Click ↑ → widget lên 1 slot, refresh giữ state.
- ✅ Click ✕ → widget biến mất, database update.
- ✅ + Thêm widget → picker modal, chỉ hiện widget chưa có.
- ✅ Add `stat-devices-online` → widget xuất hiện cuối grid.
- ✅ Reset default → toàn bộ về DEFAULT_LAYOUT.
- ✅ User A vs User B layout hoàn toàn độc lập.
- ✅ `list-my-tasks` chỉ hiện task của user (nếu có employeeId link).
- ✅ Mobile 375px → tất cả widget stack 1 col do CSS override Phase 26.

Tổng cộng **27 phase, ~183 file source**. Dashboard giờ mỗi user có UI riêng, không cần config admin.

## Anomaly detection (Phase 28)

Stats-based alerts vượt rule-based — phát hiện spend spike / CTR drop / zero-activity mà rule cố định không bắt được.

### Cơ chế z-score với rolling window 14 ngày
[lib/anomaly.ts](src/lib/anomaly.ts):
- Với mỗi CID, aggregate daily metric 14 ngày qua (trừ hôm nay) từ `CampaignDailyMetric` group by account.
- Compute **μ** (mean) và **σ** (stddev sample variance, Bessel's correction n-1).
- Cần tối thiểu **5 sample day** để có ý nghĩa thống kê.
- Với 4 metric (`cost`, `clicks`, `impressions`, `ctr`) → upsert `AnomalyBaseline`.

### 4 loại anomaly detected

| Kind | Điều kiện | Severity theo |z| |
|---|---|---|
| `COST_SPIKE` | today cost — μ ≥ +2σ | WATCH ≥2σ / ACTION ≥2.5σ / URGENT ≥3σ |
| `COST_DROP` | today cost — μ ≤ -2σ | Tương tự |
| `CTR_DROP` | today CTR — μ ≤ -2σ **và** today impressions ≥ 100 | Tương tự |
| `CLICKS_DROP` | today clicks — μ ≤ -3σ **và** baseline mean > 5 | URGENT |
| `ZERO_ACTIVITY` | today clicks = 0 **và** today impressions = 0 **và** baseline mean > 5 | URGENT |

`MIN_IMPRESSIONS_FOR_CTR = 100` chống false positive cho low-traffic day.

### Integration với alert engine
Mỗi anomaly detected → **create Alert record** với `type = "ANOMALY_<KIND>"`, severity map từ `WATCH/ACTION/URGENT` → `LOW/MEDIUM/HIGH`, meta JSON chứa `{metric, observed, baselineMean, baselineStddev, zScore, windowDays, sampleCount}` → **emit `alert-created` event** → tự động fan-out qua:
- Telegram (Phase 12)
- In-app notification (Phase 20)
- Email nếu HIGH+ (Phase 20)
- Outgoing webhook (Phase 24)
- Realtime SSE (Phase 22)

Dedupe: mỗi `(accountId, metric, kind, metricDate)` chỉ tạo 1 detection/ngày.

### Schema Phase 28 (+2 model, +1 Alert field)

```prisma
AnomalyBaseline (accountId, metric, windowDays=14, mean, stddev,
                 sampleCount, minValue, maxValue, computedAt)
                 @@unique([accountId, metric])

AnomalyDetection (accountId, cid, metric, kind, observedValue,
                  baselineMean, baselineStddev, zScore,
                  severity, alertId?, metricDate, detectedAt)

Alert (+ meta String?) // JSON payload dùng cho cả anomaly + custom alert
```

### Trigger

| Endpoint | Method | Auth | Frequency |
|---|---|---|---|
| `/api/cron/anomaly-scan` | POST/GET | Bearer `CRON_TOKEN` | Docker sidecar mỗi `ANOMALY_INTERVAL_HOURS` (default 6h) |
| `/api/anomaly-scan` | POST | MANAGER+ session | Manual run tay từ UI |

Docker cron sidecar (Phase 21) đã update: reports tick mỗi 5min, anomaly tick mỗi 6h (72 report ticks = 1 anomaly tick với default). Env mới: `ANOMALY_INTERVAL_HOURS`.

### `/anomalies` page
Sidebar cluster "Quản lý Ads" thêm tab **Anomaly detection**.

- **Detection tab**: table 60 detection gần nhất — khi/CID/kind/metric/observed/baseline (μ, σ)/z-score/severity/link alert. Z-score bôi đỏ nếu |z| ≥ 3.
- **Baselines tab**: mỗi account 1 card hiển thị 4 metric baseline (μ, σ, min, max, n samples). Filter search CID/name.
- **Chạy scan ngay** button (MANAGER+): trigger endpoint tay + hiện kết quả `X account scanned, Y baseline updated, Z anomaly detected`.

### Verify checklist
- ✅ Có ít nhất 5 daily metric cho 1 CID → baseline sinh khi scan.
- ✅ Inject metric today spike 3× normal → COST_SPIKE URGENT alert xuất hiện `/alerts` + Telegram + notification.
- ✅ Metric today = 0 nhưng μ_clicks > 5 → ZERO_ACTIVITY alert.
- ✅ Scan lần 2 cùng ngày → không dup Alert (dedupe by `metricDate`).
- ✅ `/anomalies` Baselines tab: filter "348" → chỉ hiện CID chứa "348".
- ✅ Docker cron: log `[timestamp] anomaly-scan status=200 {"ok":true,"accountsScanned":N,"anomaliesDetected":M}`.

Tổng cộng **28 phase, ~189 file source**. Alert engine giờ 2 tầng: rule-based (Phase 11) + stats-based (Phase 28).

## Remote command channel (Phase 29)

CRM push commands realtime tới từng extension device qua SSE — thay HTTP polling.

### Cơ chế
1. Extension MV3 service worker mở SSE tới `/api/extension/stream?deviceId=X`, header `Authorization: Bearer <EXTENSION_DEVICE_TOKEN>`.
2. Server flush pending commands (status=PENDING, chưa expire) ngay khi connect + push realtime khi có command mới (in-memory `device-bus` keyed by deviceId).
3. Extension execute → POST `/api/extension/ack {commandId, deviceId, status: "ACK"|"FAILED", result}`.
4. Heartbeat 25s giữ connection alive + touch `ExtensionDevice.lastSeenAt`.
5. Auto-reconnect với exponential backoff 1s → 60s cap.

### 6 command kinds
| Kind | Payload | Extension side handler |
|---|---|---|
| `sync-now` | — | Flush snapshot queue + trigger full sync ngay |
| `refresh-cid` | `{cid}` | Reload tab đang mở CID đó (re-fetch RPC) |
| `open-cid` | `{cid}` | `chrome.tabs.create({url: aw/overview?ocid=...})` background |
| `cycle-all` | `{force?}` | Chạy account cycler qua discovered CIDs |
| `ping` | — | Return `{pong, captures, snapshots}` — health check |
| `restart` | — | `chrome.runtime.reload()` sau 500ms |

Extensible: `onCommand(kind, handler)` API cho phép thêm handler mới không sửa command-stream.js.

### Schema Phase 29 (+1 model)
```prisma
DeviceCommand (deviceId, kind, payload JSON?, status
               PENDING/DELIVERED/ACK/FAILED/EXPIRED,
               issuedBy, issuedAt, deliveredAt?, ackedAt?, result JSON?,
               expiresAt)
              @@index([deviceId, status])
```

### Endpoint Phase 29

| Endpoint | Method | Auth |
|---|---|---|
| `/api/extension/stream?deviceId=X` | GET (SSE) | Bearer `EXTENSION_DEVICE_TOKEN` |
| `/api/extension/ack` | POST `{commandId, deviceId, status, result}` | Bearer `EXTENSION_DEVICE_TOKEN` |
| `/api/devices/[id]/command` | POST `{kind, payload, ttlSeconds}` | ADMIN+ (session) |
| `/api/devices/[id]/commands` | GET (history) | ADMIN+ |

### `/devices` admin page
Sidebar admin cluster thêm **Devices**:
- Devices table: chấm xanh nếu `lastSeenAt < 60s`, hiện version + GPM profile + sync count
- Click row → select device
- Right panel: Kind selector (6 kinds) + hint + payload JSON input (nếu cần)
- **Send command** button → queue + push realtime + Recent commands table refresh
- Recent commands table: status color-coded (PENDING orange, DELIVERED blue, ACK green, FAILED red, EXPIRED gray), delivered/acked timestamps, payload + result JSON preview

### Extension MV3 client
[lucky-player-ext/src/lib/command-stream.js](../lucky-player-ext/src/lib/command-stream.js):
- Fetch với `Accept: text/event-stream` → hold stream reader → parse SSE format `data: <json>\n\n`
- Auto-reconnect: 1s → 2s → 4s → … → 60s cap on disconnect
- Registered handlers dispatch by kind + auto-ack với result
- Wire vào `onInstalled` + `onStartup` của service-worker.js

### Verify checklist
- ✅ Extension load → SSE connect log `command-stream connected`
- ✅ Admin click "Sync now" cho device X → command hiện ngay ở extension log, sync trigger
- ✅ Command status: PENDING → DELIVERED (khi extension nhận) → ACK (khi extension ack)
- ✅ Extension offline → command status vẫn PENDING, expire sau 5 phút
- ✅ Extension reconnect → drain pending commands ngay lập tức
- ✅ `ping` command → result show `{pong, captures, snapshots}` trong table

Tổng cộng **29 phase, ~197 file source** (+ extension +2 file). Extension giờ có bidirectional channel với CRM.

## Full-text search v2 với ranked scoring (Phase 30)

Upgrade `/api/search` (Phase 23) → **v2 với BM25-lite scoring, facets, history, snippet highlight**.

### BM25-lite scoring
[lib/search.ts](src/lib/search.ts) `searchAll(query, session, opts)`:
- **Tokenize**: split query bằng `\s,;`, filter len ≥1, lowercase → array tokens
- **Multi-token AND**: nếu tất cả tokens có mặt → bonus +20
- **Match tiers per token per field**:
  - Exact match (case-insensitive) → +100
  - Starts with → +50
  - Contains → +10
- **Field weights**:
  - Title / name / code → 1.0
  - CID / project code → 1.2 (identifier bias)
  - Email → 0.7
  - Description / note / message → 0.4
- Score aggregate → sort descending → dedupe by `type:id`

### Snippet highlight
Return 90-char snippet quanh first match trong description/note/message với `…` ellipsis.

### Facet counts
Response `facets: { account: 12, campaign: 3, alert: 2, ... }` — cho phép UI chip filter click by type.

### Access control
- CID/campaign filtered qua `visibleAccountsFilter(session)` — MEDIA_BUYER chỉ thấy CID gán mình.
- Employee category chỉ hiện cho MANAGER+.
- Task cho MEDIA_BUYER chỉ hiện task mình (assignedEmployeeId match).
- ADMIN-only pages (`/api-keys`, `/webhooks`, `/devices`, `/users`, `/permissions`, ...) chỉ hiện cho ADMIN+.

### Search history per-user
- Schema `SearchHistory (userId, query, category, hitCount, createdAt)`.
- Auto-save mỗi query có kết quả (unless `?save=0`).
- Dedupe by query text — 10 gần nhất, unique.
- User có thể clear qua nút "Xoá" hoặc DELETE `/api/v2/search/history`.

### API Phase 30

| Endpoint | Method | Auth |
|---|---|---|
| `/api/v2/search?q=&type=&limit=&save=0` | GET | Session |
| `/api/v2/search/history` | GET | Session |
| `/api/v2/search/history` | DELETE | Session |

### UI upgrade

**CommandPalette (Ctrl+K)** ([CommandPalette.tsx](src/components/CommandPalette.tsx)):
- Empty state: Recent searches list — click restore query + category
- Có kết quả: **facet chip row** (All / Accounts / Campaigns / …) với count, click filter
- Kết quả grouped theo type với header + count
- Score hiển thị bên phải mỗi hit (mono font, opacity 0.6)
- Snippet italic dưới sub-text nếu match trong description/message
- Footer: `X hits · Yms` timing

**`/search` page** ([search/page.tsx](src/app/(dash)/search/page.tsx)):
- Full-page search với table 200 hits (vs 40 ở palette)
- Category chip row với facet counts inline `Accounts (12)`
- Recent history 20 items khi empty query
- URL state: `?q=&type=` — shareable, browser back/forward
- Auto-search khi typing (200ms debounce)

Sidebar Tools cluster thêm tab **Search** — vào page cho query dài / bookmark URL.

### Postgres tsvector upgrade path (production)
Ở dev SQLite dùng LIKE contains (đủ tốt cho < 10k rows/table). Ở Postgres prod với 100k+ rows nên upgrade sang `tsvector` cho performance:

```sql
-- Chạy migration SQL sau khi prisma migrate (Postgres only):
ALTER TABLE "GoogleAdsAccount" ADD COLUMN search_tsv tsvector
  GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', coalesce("cid",'')), 'A') ||
    setweight(to_tsvector('simple', coalesce("accountName",'')), 'B') ||
    setweight(to_tsvector('simple', coalesce("note",'')), 'C')
  ) STORED;
CREATE INDEX idx_account_tsv ON "GoogleAdsAccount" USING GIN (search_tsv);

-- Tương tự cho Campaign, Employee, Task, Alert
```

Sau đó update `lib/search.ts` để dùng `$queryRaw` với `search_tsv @@ plainto_tsquery('simple', ${query})` cho các bảng lớn. Fallback về LIKE khi query không parse được.

### Verify checklist
- ✅ Gõ "payment 348" ở palette → hits multi-type, filter chip "Accounts" work
- ✅ Empty query → Recent searches hiện, click restore
- ✅ MEDIA_BUYER search employee → không có kết quả (RBAC filter)
- ✅ `/search?q=budget&type=alerts` → URL-driven, bookmarkable
- ✅ Score column: exact CID match "348-992-7562" score ≥ 120, contains score ~10-30
- ✅ Snippet: search "hidden limit" trong alert message → hiển thị `…hidden limit reached at $500…`
- ✅ History dedupe: search "test" 3 lần → chỉ 1 entry trong recent

Tổng cộng **30 phase, ~204 file source**. Search giờ **ranked, faceted, personalized** — power-user friendly.

## E2E test suite Playwright + CI (Phase 31)

Automated regression suite chống break khi ship phase mới. **7 spec, 40+ test, 2 project (desktop + mobile), 1 CI workflow**.

### Test setup
- [playwright.config.ts](playwright.config.ts) — 2 project (chromium-desktop + chromium-mobile iPhone 13), sequential mode `workers: 1` để tránh race trên shared test DB, retry 2× ở CI, trace + video `retain-on-failure`.
- **webServer** — Playwright tự spawn `npm run start -- -p 3100` với isolated env: `test.db` SQLite riêng, test JWT/AUTH secret cố định, seed `e2e-owner@luckycrm.local` / `e2e-lucky-123`.
- [tests/e2e/fixtures.ts](tests/e2e/fixtures.ts) — extends `test` với `loggedInPage` fixture auto login before each test + `createApiKey()` helper.

### 7 spec file coverage

| Spec | Test coverage |
|---|---|
| [auth.spec.ts](tests/e2e/auth.spec.ts) | Login render / invalid → error / success → dashboard / logout / protected redirect / **lockout 429 sau 6 fail** |
| [dashboard.spec.ts](tests/e2e/dashboard.spec.ts) | Widget grid render / Editor mode reveal ↑↓✕ / sidebar nav 3 links / theme toggle persist / **mobile hamburger 375px viewport** |
| [search.spec.ts](tests/e2e/search.spec.ts) | Ctrl+K palette open / empty state Recent / typing + facet chips / URL-driven /search / API v2 ranked hit |
| [public-api.spec.ts](tests/e2e/public-api.spec.ts) | 401 no key / 401 bogus / 200 với valid key / **revoke ngay → 401** / **scope enforce 403 khi thiếu** |
| [extension.spec.ts](tests/e2e/extension.spec.ts) | Sync + stream + ack all require device token / admin /devices renders |
| [alerts-anomaly.spec.ts](tests/e2e/alerts-anomaly.spec.ts) | /alerts render / /anomalies 2 tabs + scan button / POST /api/anomaly-scan trả accountsScanned+baselinesUpdated+anomaliesDetected / notifications |
| [security-2fa.spec.ts](tests/e2e/security-2fa.spec.ts) | /security render / setup 2FA click → QR + secret visible / /api/2fa/setup 401 anon |
| [webhooks-reports.spec.ts](tests/e2e/webhooks-reports.spec.ts) | **In-process http-echo server** nhận webhook test → verify `X-Lucky-Signature: t=<ts>,v1=<hex>` format, /reports page render |

### CI workflow [.github/workflows/e2e.yml](../.github/workflows/e2e.yml)

Push/PR main → 6 step:
1. Checkout + Node 20 + npm cache
2. `npm ci`
3. Prisma db push + generate + seed (SQLite `test.db`)
4. `npm run build`
5. `npx playwright install --with-deps chromium`
6. `npx playwright test` với CI=true → retry 2×, github reporter
7. Upload `playwright-report/` artifact 7-day retention

Concurrency group per-branch cancel-in-progress.

### Scripts

```json
"test:e2e": "playwright test",
"test:e2e:ui": "playwright test --ui",
"test:e2e:desktop": "playwright test --project=chromium-desktop",
"test:e2e:mobile": "playwright test --project=chromium-mobile"
```

Run local:
```powershell
npm install
npx playwright install chromium
$env:DATABASE_URL="file:./test.db"
npx prisma db push
npx prisma db seed
npm run build
npm run test:e2e
# hoặc UI mode với time-travel debugger:
npm run test:e2e:ui
```

Failure output: `playwright-report/index.html` mở → xem trace viewer với DOM snapshot + network + console log per step.

Xem thêm [tests/README.md](tests/README.md).

Tổng cộng **31 phase, ~213 file source** (+ 12 test file). Regression suite chống break khi ship phase mới.

## DB backup admin UI (Phase 32)

Admin self-service: list / download / trigger manual / delete backup files từ Docker sidecar.

### Cơ chế
- Docker `backup` sidecar (Phase 18) chạy `pg_dump | gzip` mỗi `BACKUP_INTERVAL_HOURS` (default 24h) vào volume `./backups`, retain `BACKUP_RETENTION_DAYS` (default 7d).
- Phase 32 mount cùng volume `./backups:/backups` vào **webapp container** → Node.js đọc filesystem trực tiếp.
- Env mới: `BACKUPS_DIR=/backups` (mặc định `./backups` khi dev).
- Dockerfile thêm `postgresql-client + gzip` để manual backup từ webapp gọi được `pg_dump`.

### [lib/backup.ts](src/lib/backup.ts)
- `detectDbKind()` — parse `DATABASE_URL` → `postgres` | `sqlite` | `unknown`, redact password trong hint.
- `listBackups()` — scan `BACKUPS_DIR` filter `.sql.gz | .db | .db.gz`, sort DESC by mtime, tag `auto` (từ sidecar naming) vs `manual` vs `unknown`.
- `triggerBackup(reason)`:
  - **Postgres**: `spawn sh -c 'pg_dump $DATABASE_URL | gzip > file.sql.gz'`, capture stderr, resolve với ok+file hoặc exit code.
  - **SQLite**: `fs.copyFile(dev.db, backups/lucky-crm-manual-<ts>.db)`.
- `backupStream(name)` — validate `[a-z0-9._-]+` + path traversal check (`path.resolve` phải startsWith `BACKUPS_DIR`), return `createReadStream`.
- `deleteBackup(name)` — cùng guardrails.
- `restoreCommandHint(name)` — trả command tự chạy tay cho postgres/sqlite (không có nút auto-restore để chống tai nạn).

### API Phase 32

| Endpoint | Method | Role | Purpose |
|---|---|---|---|
| `/api/backups` | GET | ADMIN+ | List files + DB kind + hint |
| `/api/backups` | POST | OWNER | Trigger manual backup |
| `/api/backups/[name]` | GET | ADMIN+ | Download stream (`application/gzip`) |
| `/api/backups/[name]` | DELETE | OWNER | Xoá file |
| `/api/backups/[name]/restore-hint` | GET | OWNER | Return command hint copy-paste |

Mọi action audit `BACKUP.CREATE/DOWNLOAD/DELETE`. Filename validation regex chống path traversal.

### `/backups` admin page
- Header card: N file · tổng size · nút **📦 Backup ngay** (OWNER)
- Table: file / kind badge (auto/manual/unknown color-coded) / size / created / actions
- Actions per row: **⬇ Download** (ADMIN+) · **Restore hint** (OWNER) · **Xoá** (OWNER)
- **Restore hint modal**: hiển thị command copy-paste cho postgres/sqlite với warning đỏ. Không có button auto-execute — force admin làm tay để hạn chế lỗi phá DB.

Sidebar admin cluster thêm **DB backups**.

### Restore command generated

**Postgres:**
```sh
docker compose exec -T db sh -c 'psql -U $POSTGRES_USER -d postgres -c "DROP DATABASE $POSTGRES_DB" && psql -U $POSTGRES_USER -d postgres -c "CREATE DATABASE $POSTGRES_DB"'
docker compose exec -T db sh -c 'gunzip < /backups/<file>.sql.gz | psql -U $POSTGRES_USER -d $POSTGRES_DB'
```

**SQLite (dev):**
```sh
cp backups/<file>.db "$(echo $DATABASE_URL | sed 's/^file://')"
```

### Verify checklist
- ✅ Docker sidecar chạy đủ 24h → file `lucky-crm-YYYYMMDD_HHMMSS.sql.gz` xuất hiện `/backups/` list
- ✅ /backups page hiển thị file với size + created rel time
- ✅ Download button → browser tải file `.sql.gz`
- ✅ OWNER click 📦 Backup ngay → file `manual-<ts>.sql.gz` xuất hiện trong table
- ✅ ADMIN không phải OWNER → không thấy 📦 Backup ngay / Xoá / Restore hint button
- ✅ Filename manipulation `../etc/passwd` → 400 `path-traversal`
- ✅ Audit log ghi BACKUP.CREATE / DOWNLOAD / DELETE với user + IP

Tổng cộng **32 phase, ~217 file source**. Backup workflow self-service — không cần SSH vào server nữa.

## Multi-tenancy workspace (Phase 33)

Turn Lucky CRM thành **agency-ready platform** — 1 instance phục vụ nhiều client với tenant isolation.

### Schema Phase 33 (+2 model, +3 nullable FK)

```prisma
Workspace (slug @unique, name, status ACTIVE|ARCHIVED, planTier)
Membership (userId + workspaceId @unique, role OWNER|ADMIN|MANAGER|MEMBER|VIEWER, isDefault)
User (+ memberships Membership[])
GoogleAdsAccount (+ workspaceId Int?)
Project (+ workspaceId Int?)
Employee (+ workspaceId Int?)
```

Nullable FK để **backward-compatible** với data cũ. Backfill script chuyển tất cả về workspace "default".

### Membership model
- 1 user có thể là member nhiều workspace — mỗi workspace có role riêng (không share global role).
- `isDefault: true` cho membership user lần đầu — quyết định workspace nào auto-select khi login.
- Global `User.role` vẫn giữ để backward compat + workspace-cross admin functions (như tạo workspace mới).

### Backfill migration [prisma/backfill-workspaces.mjs](prisma/backfill-workspaces.mjs)
Idempotent script:
1. Create Workspace `slug="default"`, `name="Default workspace"` (nếu chưa có)
2. Add mỗi user hiện có làm Membership với global role gán vào workspace default, `isDefault=true`
3. `updateMany({ workspaceId: null })` → set `workspaceId = defaultWorkspace.id` cho GoogleAdsAccount / Project / Employee

Chạy sau migrate:
```powershell
npm run backfill:workspace
```

### Session workspace resolution
[lib/workspace.ts](src/lib/workspace.ts) `resolveActiveWorkspace(session)`:
1. Đọc cookie `lucky_workspace` — nếu user còn membership → dùng đó
2. Fallback: membership có `isDefault=true`
3. Fallback: membership đầu tiên theo createdAt
4. `null` nếu user không có membership nào

Cookie persistent 30 ngày, `sameSite: lax`, `httpOnly: false` (để client-side switcher xem).

### API Phase 33

| Endpoint | Method | Role |
|---|---|---|
| `/api/workspaces` | GET | Session (return my memberships + all if OWNER) |
| `/api/workspaces` | POST `{name}` | OWNER (global) |
| `/api/workspaces/switch` | POST `{workspaceId}` | Membership check |
| `/api/workspaces/[id]/members` | GET | Session |
| `/api/workspaces/[id]/members` | POST `{email, role}` | Workspace OWNER hoặc global OWNER |
| `/api/workspaces/[id]/members` | DELETE `{userId}` | Workspace OWNER (không xoá self) |

Mọi mutation audit `WORKSPACE.CREATE/MEMBER_ADD/MEMBER_REMOVE`.

### UI Phase 33

**Header WorkspaceSwitcher** ([WorkspaceSwitcher.tsx](src/components/WorkspaceSwitcher.tsx)):
- Nút hiển thị workspace hiện tại với chấm xanh + tên (max 140px ellipsis)
- Dropdown 260px: list all memberships với role + isDefault badge, chấm xanh cho active
- Click switch → POST `/api/workspaces/switch` + `window.location.reload()` để re-fetch server data

**/workspaces page** ([workspaces/page.tsx](src/app/(dash)/workspaces/page.tsx)):
- 2-col grid: My workspaces list (trái) + Members panel (phải)
- Click row workspace → load members table + invite form (nếu là workspace OWNER)
- Global OWNER thấy form "Tạo workspace mới"
- Members: OWNER workspace có thể invite (email + role select) + xoá (trừ self)

Sidebar admin cluster thêm **Workspaces**.

### Scoping helper (future use)
```typescript
import { workspaceScope } from '@/lib/workspace';
const ws = await resolveActiveWorkspace(session);
const accounts = await prisma.googleAdsAccount.findMany({
  where: { ...workspaceScope(ws), status: 'ACTIVE' },
});
```

**Lưu ý Phase 33 là plumbing** — chưa retrofit toàn bộ page queries để respect workspaceId. Phase 34+ sẽ update từng module để filter theo active workspace. Nếu dùng single-tenant (99% case) thì cứ để mọi thứ ở workspace "default" và không thay đổi behavior.

### Verify checklist
- ✅ `npx prisma db push` + `npx prisma generate` → schema mới apply
- ✅ `npm run backfill:workspace` → default workspace + memberships tạo, data cũ scoped
- ✅ Header hiển thị "Default workspace" pill với chấm xanh
- ✅ Global OWNER tạo workspace "Client X" → xuất hiện trong dropdown
- ✅ Switch sang "Client X" → cookie đổi, layout refresh (dashboard vẫn hiện data cũ vì chưa retrofit query — plumbing OK)
- ✅ Invite user@example.com vào workspace → user login vào và thấy 2 workspace trong dropdown
- ✅ Workspace OWNER xoá member → member đó không còn thấy workspace đó

Tổng cộng **33 phase, ~226 file source** (+2 model, +3 field, +1 script). Foundation cho agency multi-tenant hosting đã ready.
```
