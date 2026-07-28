# Project Handoff — LuckyCRM + Lucky Player (LuckyX)

> File này ghi lại toàn bộ context, quyết định kiến trúc, bug đã fix, và roadmap của dự án — để chuyển việc phát triển từ Claude Code sang Cursor (hoặc bất kỳ AI coding tool nào khác) mà không mất context.
>
> Ngày viết: 2026-07-06 · Version extension hiện tại: **v0.5.5** · Vị trí: `k:\CBC\CODE\LuckyCRM and LuckyPlayer\`

---

## 1. Tổng quan dự án

Hệ thống gồm **2 phần chính**:

1. **`lucky-crm/`** — Next.js webapp quản trị agency chạy Google Ads (CRM nội bộ: nhân sự, tài khoản Ads, campaign, billing, affiliate, gamification...)
2. **`lucky-player-ext/`** — Chrome Extension MV3 (tên gọi "Lucky Player" / "LuckyX") — companion extension chạy trên `ads.google.com`, tự động extract dữ liệu account/campaign/billing rồi sync về Lucky CRM qua API `/api/extension/sync/google-ads`.

Người dùng chạy Google Ads qua **GPM (antidetect browser)** với nhiều profile/tab song song (mỗi tab 1 CID khác nhau) — extension phải nhận diện đúng CID theo từng tab độc lập.

### Thư mục quan trọng
```
LuckyCRM and LuckyPlayer/
├── lucky-crm/                    # Next.js CRM webapp
│   ├── prisma/schema.prisma      # DB schema (GoogleAdsAccount model quan trọng)
│   └── src/
│       ├── app/api/extension/    # API nhận sync từ extension
│       └── lib/sync-upsert.ts    # Map field extension → DB
├── lucky-player-ext/              # Chrome Extension MV3
│   ├── manifest.json              # version hiện tại: 0.5.5
│   ├── AUDIT_EXTRACTION.md        # Audit kiến trúc extract (đọc file này!)
│   ├── FORMULA_EXTRACTION.md      # Công thức 4-tier stability pyramid (đọc file này!)
│   └── src/
│       ├── inject/hook.js         # MAIN world — monkey-patch fetch/XHR để bắt RPC
│       ├── content/
│       │   ├── bridge.js          # relay MAIN → ISOLATED → SW
│       │   ├── account-detector.js # detect CID từ URL params
│       │   ├── dom-fallback.js    # 1000+ dòng — multi-strategy DOM scan (QUAN TRỌNG)
│       │   ├── bubble.js          # Shadow DOM UI overlay
│       │   └── main.js            # orchestration, SPA nav detection
│       ├── background/
│       │   ├── service-worker.js  # message router, sync tới CRM
│       │   └── page-prefetch.js   # auto-mở tab ẩn để lấy data khi thiếu
│       └── lib/
│           ├── parsers/           # RPC response parsers (campaign, ad, billing, overview, account)
│           ├── normalize.js       # router: RPC endpoint → parser tương ứng
│           └── snapshots.js       # persist chrome.storage.local, merge logic (QUAN TRỌNG)
├── resource/                      # HTML source thật + extension mẫu tham khảo
│   ├── RESOURCE T7/               # HTML source Google Ads UI mới nhất (t1-t5.txt)
│   ├── TXT/                       # HTML source cũ hơn
│   └── cybercoms-ads-ext/         # Extension đối thủ tham khảo logic
├── Caddyfile.production           # Multi-domain Caddy config
└── DEPLOY_LUCKYCRM.md             # Runbook deploy
```

---

## 2. Ràng buộc bắt buộc (Master Prompt §1.5) — KHÔNG ĐƯỢC VI PHẠM

Khi sửa code liên quan tới extraction/RPC/token, LUÔN LUÔN giữ nguyên các nguyên tắc này:

- ❌ Không lấy password
- ❌ Không lấy cookie (browser tự attach, extension không đọc/lưu)
- ❌ Không đánh cắp session token (không exfiltrate `f.sid`, `acx-v-clt`)
- ❌ Không bypass bảo mật Google
- ❌ Không giả mạo người dùng (impersonation)
- ✅ Chỉ thu thập dữ liệu từ tài khoản mà user sở hữu/quản lý hợp pháp
- ✅ Logger phải redact: KHÔNG log `Authorization`, KHÔNG log raw cookie, KHÔNG log `f.sid`/`acx-v-clt`
- ✅ Bubble UI palette: CHỈ trắng/xám/đen cho text, xanh lá/đỏ/vàng cho chỉ số (không dùng yellow/orange lung tung)

Ý định tương lai (đã audit, CHƯA implement): "Bearer Token Direct Call" — silent RPC dùng token đã bắt được từ hook.js để tự fetch thêm data không cần user thao tác. Đã có ethics review trong `AUDIT_EXTRACTION.md` Part 3 Priority 4 — **chỉ nên làm READ-only + opt-in checkbox**, KHÔNG bao giờ đụng MUTATE endpoints.

---

## 3. Kiến trúc extraction — 4 tầng

```
L1. URL params        (account-detector.js)  — CID, campaignId, authuser — ⭐⭐⭐⭐⭐ ổn định nhất
L2. RPC hook + parser (hook.js → normalize.js → parsers/*.js) — ⭐⭐⭐⭐ schema Google ít đổi
L3. DOM fallback      (dom-fallback.js)       — ⭐⭐ fragile khi Google đổi UI, có multi-strategy + confidence scoring
L4. Auto-prefetch tab (page-prefetch.js)      — mở tab ẩn /aw/billing, /aw/campaigns, /aw/ads khi thiếu data
```

**Nguyên tắc**: RPC luôn ưu tiên hơn DOM. DOM chỉ là safety net khi RPC chưa fire (VD user vừa mở tab, hoặc page không trigger RPC cần thiết).

### Công thức DOM selector — "4-tier stability pyramid"

(Chi tiết đầy đủ trong `lucky-player-ext/FORMULA_EXTRACTION.md`, đọc file đó nếu cần mở rộng thêm field mới)

```
Tier 1: ANCHOR (custom element tag)     ⭐⭐⭐⭐⭐  <top-campaigns-card>, <ad-extensions-card>
Tier 2: SEMANTIC CLASS (no-hash)        ⭐⭐⭐⭐   .parent-breadcrumb-text, .domain-url, .entity-name-text
Tier 3: ARIA-LABEL PATTERN (i18n risk)  ⭐⭐⭐    "Found in campaign X", "Choose metric N of M"
Tier 4: TEXT MICROFORMAT (screen-reader)⭐⭐⭐⭐   "{name}: {Metric}: {value}, ..."
```

Formula chuẩn: `[TIER1_ANCHOR] [TIER2_SEMANTIC_CLASS]` → resilient khi Google đổi 1 tầng. KHÔNG BAO GIỜ dùng hash class `_ngcontent-xxx-NN` (đổi mỗi lần Google deploy).

Mọi selector CSS mới PHẢI có comment trỏ về file HTML nguồn trong `resource/RESOURCE T7/t*.txt` để reviewer verify được.

---

## 4. Lịch sử version + bug đã fix (từ v0.4.3 → v0.5.5)

| Version | Thay đổi chính |
|---|---|
| v0.4.3 | Domain detection strict với 3-signal voting (header +3, label sibling +2, tracking link +5) |
| v0.5.0 | RPC-first architecture: tách router `AdGroupAdService` ra parser riêng (`ad.js`), extract `finalUrls`, `mergeNormalized` derive `currentCampaignName`/`advertisingDomain` từ RPC |
| v0.5.1 | CSS redesign chuyên nghiệp (white/black/gray text + green/red/amber metrics), Strategy 6 campaign name từ `.parent-breadcrumb-text` + aria "Found in campaign" |
| v0.5.2 | **Fix bug Clicks = 5,000,000,000**: `extractIntWithSuffix` cũ ưu tiên regex K/M/B suffix TRƯỚC plain integer → text "5B" (từ insight card) thắng "38" (số thật). Fix: single regex first-match-wins + `FIELD_MAX` sanity clamp (`campaignsClicks: 1e8`, `campaignsImpressions: 1e10`, `campaignsCtr: 100`) |
| v0.5.3 | Proto numbered-key fallback trong parsers RPC (`deepFindByProtoPath`, `findByKeyOrPath`) — hỗ trợ shape `{"7": {"1": val}}` khi Google trả proto-over-JSON thay vì denormalized. Thêm bubble source badge (RPC/DOM/MOCK) + parser miss telemetry log |
| v0.5.4 | Strategy 7 (invisible-row screen-reader text, confidence 95) + Strategy 8 (entity-name-text trong `<top-campaigns-card>`, confidence 92) cho campaign name trên `/aw/overview`. Domain scan scope trong `<ad-preview-chart>`/`<ad-extensions-card>` (weight 12 vs 8 global) |
| **v0.5.5** | **2 fix kiến trúc quan trọng** (xem §5 bên dưới) — first-hit-wins → confidence-based selection; fillNullsOnly → confidence-aware merge |

### Bug catalog đầy đủ (root cause → fix)

1. **`chrome.runtime.openOptionsPage is not a function`** trong content script → proxy qua SW message `open-options`
2. **Bubble popup tràn xuống dưới viewport** → `_scheduleReflow()` dùng `requestAnimationFrame` + inline `maxHeight`
3. **CID sai (831-397-4796 thay vì 462-052-5754)** → bridge.js ưu tiên `__u` RPC param thay vì URL `ocid`. Fix: URL `ocid` = source of truth
4. **Multiple domain lẫn nhau (arcads.ai + adwww.arcads.ai + creatify.ai)** → strict labeled context + voting system
5. **Campaign name = "ID01"** (account label) thay vì "R1-Arcads" → `document.title` parse dính account label. Fix: extend `CAMPAIGN_TITLE_IGNORE` regex skip `ID\d+`, currency codes, dates
6. **Clicks = 5,000,000,000** → xem v0.5.2 ở trên
7. **Campaign name = "Get started with Google Ads"** → xem §5 bên dưới (bug mới nhất, v0.5.5)

---

## 5. v0.5.5 — 2 bug kiến trúc vừa fix (2026-07-06)

User báo bug qua screenshot: bubble hiển thị **"Campaign Name: Get started with Google Ads"** thay vì "R1-Arcads" thật, dù badge account/campaign performance bên trên đều đúng (Clicks: 34, Cost: 105,000 KRW khớp UI).

### Root cause #1 — "first-hit-wins theo thứ tự code, không theo confidence"

`scanPrimaryCampaignName()` trong `dom-fallback.js` được viết dạng cascade: mỗi Strategy `return` NGAY khi tìm thấy match, bất kể confidence gán cho nó cao hay thấp. Strategy 4 (heading `h1`/`h2` trong `<main>`, confidence chỉ 40) chạy TRƯỚC Strategy 7/8 (confidence 95/92, thêm ở v0.5.4) trong thứ tự code, và bắt trúng text của banner onboarding "Get started with Google Ads" (heading hợp lệ theo mọi điều kiện length/pattern cũ) → return ngay → Strategy 7/8 chính xác hơn không bao giờ có cơ hội chạy.

**Fix**: Refactor toàn bộ hàm từ "return-on-first-match" sang "collect all candidates → sort by confidence → return highest". Đồng thời mở rộng `CAMPAIGN_TITLE_IGNORE` regex để skip thêm pattern CTA/onboarding: `get\s*started.*`, `set\s*up\s+.*`, `welcome\s+to.*`, `see\s+which.*`, `your\s+results?`, `performance\s+summary`, `your\s+performance.*`.

File: `lucky-player-ext/src/content/dom-fallback.js` — hàm `scanPrimaryCampaignName()`.

### Root cause #2 — "giá trị sai bị cache vĩnh viễn, không tự sửa được"

`mergeDomScan()` trong `snapshots.js` dùng `fillNullsOnly()` — CHỈ ghi field khi field đó đang `null`. Hệ quả: nếu 1 lần scan DOM sai (như bug #1 ở trên) lỡ ghi "Get started with Google Ads" vào snapshot lưu trong `chrome.storage.local`, thì MỌI lần scan sau (kể cả khi tìm đúng "R1-Arcads") KHÔNG BAO GIỜ ghi đè lại được, vì field đã "có giá trị" (không còn null).

**Fix**: Thêm `fieldConfidence` map vào snapshot object, thêm hàm `mergeWithConfidence()` — field mới thắng field cũ khi `newConfidence >= oldConfidence`. Field từ RPC luôn được stamp `confidence = 100` (hằng số `RPC_CONFIDENCE`) để DOM (max 95) không bao giờ ghi đè RPC. `FieldRegistry` trong `dom-fallback.js` được thêm method `confidenceMap()` để expose confidence ra ngoài, forward qua message `dom-captured` → `service-worker.js` → `mergeDomScan()`.

Files thay đổi:
- `dom-fallback.js`: `FieldRegistry.confidenceMap()`, `scan()` return thêm `fieldConfidence`
- `main.js`: `compact` message (gửi lên SW) thêm `fieldConfidence: scan.fieldConfidence`
- `service-worker.js`: `onDomCaptured()` forward `fieldConfidence` vào `mergeDomScan()`
- `snapshots.js`: `emptySnapshot()` thêm `fieldConfidence: {}`; `mergeNormalized()` stamp `RPC_CONFIDENCE=100`; `mergeDomScan()` dùng `mergeWithConfidence()` thay `fillNullsOnly()` cho account/billing fields

**Bài học kiến trúc** (áp dụng cho mọi field extract tương lai): bất kỳ field nào có thể thay đổi giá trị qua nhiều lần scan (campaign đang xem, domain đang chạy...) PHẢI đi qua confidence-aware merge, không được dùng fill-nulls-only. Field ổn định tuyệt đối theo thời gian (VD account currency) thì fill-nulls-only vẫn ổn.

---

## 6. Roadmap chưa làm (từ `AUDIT_EXTRACTION.md`)

| Version dự kiến | Nội dung | Effort |
|---|---|---|
| v0.6.0 | Config-driven selectors — JSON hot-reload từ `aff.luckycrm.net/api/extension/config`, tránh phải publish extension update khi Google đổi UI | 4-6h |
| v0.7.0 | Health telemetry — log success rate mỗi selector/strategy về CRM dashboard, cảnh báo khi rate < 80% (phát hiện Google đổi UI trong <24h) | 3-4h |
| v0.8.0 | Bearer Token silent RPC (opt-in, READ-only) — cần review kỹ Master Prompt §1.5 trước khi ship, checkbox mặc định OFF | 3 ngày |
| v0.9+ | Thêm parser cho `InsightService`, `MultiLoginUserService`, `SettingsSummaryService`, `BudgetService`, `KeywordService` | ongoing |

---

## 7. Trạng thái deploy

- Domain `luckycrm.net` mua trên Cloudflare
- Dự kiến: `aff.luckycrm.net` = Next.js CRM app (subdomain), domain chính `luckycrm.net` = trang giới thiệu công ty
- Config: `Caddyfile.production` (multi-domain Caddy), runbook: `DEPLOY_LUCKYCRM.md` (6 bước)
- Prisma schema đã mở rộng field cho extension v0.4+ compat: `paymentThresholdAmount`, `nextPaymentDate`, `lastPaymentDate`, `lastPaymentAmount`, `lastPaymentType`, `paymentWarning`, `currentMonthNetCost`, `overdueBalanceAmount`, `adsRunningStatus`, `campaignsClicks/Impressions/Ctr/AvgCpc/Cost`, `advertisingDomains`
- `lucky-crm/src/lib/sync-upsert.ts` — map field extension → DB, đã cập nhật theo field mới

---

## 8. Cách tiếp tục trong Cursor

1. Đọc file này trước (đủ context tổng quan)
2. Đọc `lucky-player-ext/AUDIT_EXTRACTION.md` nếu cần hiểu sâu risk/optimization strategy
3. Đọc `lucky-player-ext/FORMULA_EXTRACTION.md` nếu cần thêm selector mới cho field khác (billing, payment method...)
4. File quan trọng nhất khi debug bug extract: `lucky-player-ext/src/content/dom-fallback.js` (DOM multi-strategy) + `lucky-player-ext/src/lib/snapshots.js` (merge logic)
5. Khi test: reload extension ở `chrome://extensions`, mở `/aw/overview` với 1 CID cụ thể, F12 xem console log `[Lucky Player]`, kiểm tra bubble badge (RPC=xanh/DOM=xám/MOCK=đỏ) ở footer để biết nguồn data
6. `resource/RESOURCE T7/*.txt` chứa HTML source thật từ Google Ads UI — dùng làm ground-truth khi cần thêm/sửa selector, đừng đoán mò
7. Testing account thật: CID pattern `xxx-xxx-xxxx`, campaign mẫu "R1-Arcads" chạy domain arcads.ai (dùng xuyên suốt các bug report của user)

### Quy tắc làm việc đã thống nhất với user (giữ nguyên khi chuyển tool)
- Mọi thay đổi phải **additive**, KHÔNG được phá logic đang hoạt động ổn định
- UI bubble: chỉ trắng/xám/đen cho text, xanh lá/đỏ/vàng cho chỉ số — không thêm màu khác
- Chỉ lấy **1 campaign chính** + **1 domain chính** (không list quá nhiều gây rối), trừ khi user yêu cầu multi-campaign view
- Auto — không yêu cầu user thao tác thủ công (không nút "Fetch" manual)
- Version bump mỗi lần ship: `manifest.json` version + `main.js` `PARSER_VERSION`
