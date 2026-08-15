---
id: playbook.debug
title: Debug Playbook — SYSTEM
layer: [playbook]
mechanism: derived
owns_routes:
  - /settings/debug-playbook
owns_files:
  - lucky-crm/src/app/(dash)/settings/debug-playbook/page.tsx
invariants: []
sealed: false
related: [playbook.google-material]
---

Full-flow bước-từng-bước để fix / upgrade / debug mọi chức năng & panel trong LPP + LKCRM. Áp dụng nguyên tắc KISS + scope hẹp. Chỉ SYSTEM (Jason) thấy nội dung này.

## 🔒 7 nguyên tắc bất di bất dịch

1. **Scope hẹp một block** — user nói "sửa X" → chỉ đụng block X. KHÔNG refactor hàng xóm, KHÔNG rename cleanup.
2. **Khóa cơ chế khi user OK** — user confirm "ổn" cho scope A → treat như CONTRACT, cấm sửa A tới khi cho phép.
3. **Xin dump trước khi code** — không suy đoán DOM. Bảo user dump HTML element + trạng thái trước/sau tương tác.
4. **Restore cơ chế cũ + thêm fallback**, KHÔNG viết lại. Guard: `if (!selectorCũ) → fallback`.
5. **Version bump + steps log rõ ràng** — mỗi fix = 1 version. Board log ghi step name cụ thể (VD `focus:picked-clicks`).
6. **Ship xong → hỏi 5 câu phụ** (2026-07-31) — edge case / retry / follow-up / bảo mật / UX — TRƯỚC khi khóa scope.
7. **Regression = so 2 HTML dump** (2026-08-01) — user báo "trước chạy được giờ không", PHẢI so cũ vs mới. Angular ID suffix rotate ≠ bug. Structure change mới là bug.

## ⚙️ Cross-window popup dismiss pattern (2026-08-01)

Google reauth / OAuth popup mở tab/window mới — click retry PHẢI:

1. **Wait ≥3s sau click** (Google dismiss animation + cross-window mở chậm)
2. **Dual signal check**: popup gone HOẶC new tab appeared cross-window
3. **Max attempts 6** — không spam infinite
4. **Pre-check**: nếu tab cross-window đã open → skip click hoàn toàn
5. **Log attempts + signals** để debug nếu fail

Case study: Confirm-you popup v1.0.187→189. Single signal + 700ms = spam 6 clicks. Dual + 3s = ok 1 click.

## 🔄 Workflow chuẩn cho mỗi bug report

1. **Xác định scope** — user report "X không được" → xác nhận X = block/function nào cụ thể.
2. **Xin dump nếu chưa có** — HTML element bug, DOM state trước/sau tương tác.
3. **Đọc code hiện tại của scope** — tìm exact line bug.
4. **Fix minimum** — patch chỗ đó thôi, giữ mọi thứ khác.
5. **Version bump + log** — user biết đang test bản nào, fix gì.
6. **Chờ user confirm "ổn"** — mới khoá scope + qua bug tiếp.

## 🎯 Selector Tier System (Google Ads DOM)

| Tier | Anchor | Stability |
|---|---|---|
| 1a | URL currentStep param (e.g. `currentStep=keywords_and_ads`) | ★★★★★ Google Angular router |
| 1b | Custom element tag (`<languages>`, `<sitelink-asset-editor>`, `<callout-panel>`) | ★★★★★ semantic contract |
| 2a | Stable class prefix (`.location-suggest-popup`, `.path1-rsa`) | ★★★★ hiếm đổi |
| 2b | `material-button.class-name` (`.add-button`, `.btn-yes`, `.close-button`) | ★★★★ stable component API |
| 3a | `aria-label` exact match (Location options, Callouts, Sitelink text) | ★★★ có thể i18n |
| 3b | Text content match (button text 'Save', 'Create', 'Apply') | ★★ i18n changes text |
| 4 | ID hash (`aB6BC048E-...`) | ★ đổi mỗi render |

**Luôn ưu tiên Tier 1 → 3.** Tier 4 chỉ dùng trong 1 session (aria-labelledby lookup ngay lập tức).

## ⚠️ Common Traps (Google Material Angular)

- **material-icon text prefix** — `material-icon` render `<i>add</i>` font ligature → textContent của `material-button` = 'add' + label thật. Regex phải cover: `/^(?:\+|add|add_circle)?\s*headline/i`.
- **material-radio textContent dính icon** — textContent của `<material-radio>` = 'radio_button_unchecked' + label. Query `.content div` child trực tiếp thay vì textContent.
- **norm() collapse `\s+` → 1 space** — Regex `/^X$/im` mất line boundary. Không dùng regex trên body.innerText đã norm — dùng URL guard hoặc heading role query.
- **Enter KHÔNG commit trong autocomplete** — Google Location picker: Enter không select. Phải click `material-button.add` DOM trực tiếp.
- **Angular ng-if content** — Collapsed panel (`.main.hidden`) KHÔNG có form fields trong DOM. Phải expand trước khi query input.
- **InputEvent vs Event** — Angular ngModel listens `InputEvent(inputType,data)`. Fire cả 3: focus → setter + InputEvent → blur. Xem `setInputValue` helper.
- **MV3 ISOLATED CSP block eval** — `chrome.scripting.executeScript func` phải standalone. Không import, không closure. Inline helpers vào mỗi page fn.

## 📋 Full flow: fix bug 1 panel step-by-step

1. **User report bug** — VD: "Panel X, nút Y không click được" → xác nhận X = scope nào? Y = element cụ thể?
2. **Xin dump** — HTML element Y + parent container (nếu có collapse/modal).
3. **Locate code** — `Grep pattern='X.*Y' path='src/'` → tìm block hiện tại xử lý Y.
4. **Phân tích lỗi** — Selector đổi? Text i18n? Timing race? Event type sai? Fill 4 category trap trên.
5. **Fix minimum** — Chỉ đổi 1 block, dùng Tier 1-2 selector. Không đụng helper shared, không refactor.
6. **Bump manifest.json version** — Format: `1.0.NNN-panel-scope-what-fix`.
7. **Push steps log rõ ràng** — Log `scope:action-result` mỗi bước quan trọng.
8. **User reload → test → confirm "ổn"** — Nếu fail → dump lại + iterate. Nếu OK → khóa scope + qua bug tiếp.
9. **Commit khi feature complete** — Rule `feedback_ship_online_first`. Message format `feat(scope): summary (v1.0.NNN)`.

## 🧩 Per-panel debug entry points

| Panel | File chính | Guard anchor | Test mode |
|---|---|---|---|
| $CAMP wizard M1-M8 | `src/background/actions-camp.js` | URL `currentStep` param (search-max, keywords_and_ads, review, budget, ...) | 🧪 Test mode toggle — stop sau Callouts trước wait-10s + Done |
| Verify docs | `src/background/actions-verify.js` | URL `/aw/documentupload` + h1/h2 anchor | Debug modal manual step-by-step |
| Account List | `src/background/actions-accounts.js` + `service-worker.js` | RPC whitelist 5 endpoint `/aw/_/rpc/` | Legacy 🐢 vs Parallel ⚡ Quick Refresh |
| LKCRM web (settings) | `src/app/(dash)/settings/*` | `requireSession()` + `hasAtLeast(role, min)` | Login as OWNER (system) → localhost:3000 |

## 🔑 Login as SYSTEM

Default seed credentials:

```
email: owner@luckycrm.local
password: <SEED_ADMIN_PASSWORD bạn tự đặt trong .env>
role: OWNER (= SYSTEM functionally, ROLES enum chưa thêm SYSTEM riêng)
```

**Nếu prod seed dùng env khác:** SSH droplet SGP1 (178.128.62.210) → `psql` vào db → check bảng `User` → reset password bằng bcrypt hoặc chạy lại `SEED_ADMIN_PASSWORD=xxx npx prisma db seed`.

**2FA:** nếu prod bật 2FA nhưng chưa scan QR → login lần đầu sẽ được request setup. Nếu đã bật mà mất device → cần backup code (đã save khi enable) hoặc reset qua db.

## 💾 Memory reference

- `feedback_debug_scope_narrow_kiss` — 5 nguyên tắc cứng + workflow
- `feedback_google_material_selectors` — 6 trap Google Material
- `feedback_ui_upgrade_playbook` — 10 section UI upgrade
- `feedback_ship_online_first` — commit + push khi feature complete
- `project_panel_camp_iter_final` — case study v1.0.138→175
- `project_verify_master_playbook` — Verify panel architecture
- `project_account_list_v1` + `v2_expansion` — Account List roadmap
