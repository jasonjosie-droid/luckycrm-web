# K14 · Rổ c · Ứng viên LẬU (worker phán máy)

- HEAD hash: `18bcdaf`
- Rổ: c (mọi miền còn lại · trừ K14a ∪ K14b ∪ boundary ∪ api-from ∪ lpp-file-from)
- Số cạnh phán: **406**
- Số ứng viên LẬU máy-flag: **8**

> §3.2 · Máy KHÔNG được tự gắn `lau` — chỉ nêu ỨNG VIÊN. Chủ cửa đọc thật xác nhận.
> N3: 70/76 `helper-under-labeled` là nợ scanner-whitelist §2.3, 6 là lỗ THẬT. Danh sách dưới đã lọc bỏ exempt/cron/public — vẫn cần chủ cửa xác nhận là lỗ THẬT hay nợ scanner.

## `/alerts` → `/api/alerts/run`

- Edge triple: from=`/alerts` [page] · kind=`http` · to=`/api/alerts/run` [api]
- Doors verdict: `helper-under-labeled` · expectedLocks=`["authn","role"]`
- Doors evidence: `src/app/api/alerts/run/route.ts:11`
- Hậu quả (§3.2 · nếu lỗ THẬT): call-site này đi qua cửa mà scanner đánh nhãn thiếu — kẻ ác đi vào một trong ["authn","role"] không bị chặn. Cụ thể: chủ cửa cần đọc file `src/app/api/alerts/run/route.ts` xác nhận helper cưỡng chế đủ expectedLocks.
- Khuyến nghị triage: mở door file · nếu 5 helper `checkSystemApi/requireApiKey/checkCrawlApi/checkFeature/checkCron` được gọi ở top-of-handler ⇒ nợ scanner (bump whitelist ở K14z); nếu KHÔNG có gate cưỡng chế ⇒ lỗ THẬT ⇒ D-decision fix.

## `/backups` → `/api/backups`

- Edge triple: from=`/backups` [page] · kind=`http` · to=`/api/backups` [api]
- Doors verdict: `helper-under-labeled` · expectedLocks=`["authn","role"]`
- Doors evidence: `src/app/api/backups/route.ts:10`
- Hậu quả (§3.2 · nếu lỗ THẬT): call-site này đi qua cửa mà scanner đánh nhãn thiếu — kẻ ác đi vào một trong ["authn","role"] không bị chặn. Cụ thể: chủ cửa cần đọc file `src/app/api/backups/route.ts` xác nhận helper cưỡng chế đủ expectedLocks.
- Khuyến nghị triage: mở door file · nếu 5 helper `checkSystemApi/requireApiKey/checkCrawlApi/checkFeature/checkCron` được gọi ở top-of-handler ⇒ nợ scanner (bump whitelist ở K14z); nếu KHÔNG có gate cưỡng chế ⇒ lỗ THẬT ⇒ D-decision fix.

## `/departments` → `/api/departments`

- Edge triple: from=`/departments` [page] · kind=`http` · to=`/api/departments` [api]
- Doors verdict: `helper-under-labeled` · expectedLocks=`["authn","role"]`
- Doors evidence: `src/app/api/departments/route.ts:23`
- Hậu quả (§3.2 · nếu lỗ THẬT): call-site này đi qua cửa mà scanner đánh nhãn thiếu — kẻ ác đi vào một trong ["authn","role"] không bị chặn. Cụ thể: chủ cửa cần đọc file `src/app/api/departments/route.ts` xác nhận helper cưỡng chế đủ expectedLocks.
- Khuyến nghị triage: mở door file · nếu 5 helper `checkSystemApi/requireApiKey/checkCrawlApi/checkFeature/checkCron` được gọi ở top-of-handler ⇒ nợ scanner (bump whitelist ở K14z); nếu KHÔNG có gate cưỡng chế ⇒ lỗ THẬT ⇒ D-decision fix.

## `/import` → `/api/import/json`

- Edge triple: from=`/import` [page] · kind=`http` · to=`/api/import/json` [api]
- Doors verdict: `helper-under-labeled` · expectedLocks=`["authn","role"]`
- Doors evidence: `src/app/api/import/json/route.ts:11`
- Hậu quả (§3.2 · nếu lỗ THẬT): call-site này đi qua cửa mà scanner đánh nhãn thiếu — kẻ ác đi vào một trong ["authn","role"] không bị chặn. Cụ thể: chủ cửa cần đọc file `src/app/api/import/json/route.ts` xác nhận helper cưỡng chế đủ expectedLocks.
- Khuyến nghị triage: mở door file · nếu 5 helper `checkSystemApi/requireApiKey/checkCrawlApi/checkFeature/checkCron` được gọi ở top-of-handler ⇒ nợ scanner (bump whitelist ở K14z); nếu KHÔNG có gate cưỡng chế ⇒ lỗ THẬT ⇒ D-decision fix.

## `/payroll` → `/api/payroll/compute`

- Edge triple: from=`/payroll` [page] · kind=`http` · to=`/api/payroll/compute` [api]
- Doors verdict: `helper-under-labeled` · expectedLocks=`["authn","role"]`
- Doors evidence: `src/app/api/payroll/compute/route.ts:10`
- Hậu quả (§3.2 · nếu lỗ THẬT): call-site này đi qua cửa mà scanner đánh nhãn thiếu — kẻ ác đi vào một trong ["authn","role"] không bị chặn. Cụ thể: chủ cửa cần đọc file `src/app/api/payroll/compute/route.ts` xác nhận helper cưỡng chế đủ expectedLocks.
- Khuyến nghị triage: mở door file · nếu 5 helper `checkSystemApi/requireApiKey/checkCrawlApi/checkFeature/checkCron` được gọi ở top-of-handler ⇒ nợ scanner (bump whitelist ở K14z); nếu KHÔNG có gate cưỡng chế ⇒ lỗ THẬT ⇒ D-decision fix.

## `/telegram` → `/api/telegram`

- Edge triple: from=`/telegram` [page] · kind=`http` · to=`/api/telegram` [api]
- Doors verdict: `helper-under-labeled` · expectedLocks=`["authn","role","ws"]`
- Doors evidence: `src/app/api/telegram/route.ts:31`
- Hậu quả (§3.2 · nếu lỗ THẬT): call-site này đi qua cửa mà scanner đánh nhãn thiếu — kẻ ác đi vào một trong ["authn","role","ws"] không bị chặn. Cụ thể: chủ cửa cần đọc file `src/app/api/telegram/route.ts` xác nhận helper cưỡng chế đủ expectedLocks.
- Khuyến nghị triage: mở door file · nếu 5 helper `checkSystemApi/requireApiKey/checkCrawlApi/checkFeature/checkCron` được gọi ở top-of-handler ⇒ nợ scanner (bump whitelist ở K14z); nếu KHÔNG có gate cưỡng chế ⇒ lỗ THẬT ⇒ D-decision fix.

## `/webhooks` → `/api/webhooks`

- Edge triple: from=`/webhooks` [page] · kind=`http` · to=`/api/webhooks` [api]
- Doors verdict: `helper-under-labeled` · expectedLocks=`["authn","role","ws"]`
- Doors evidence: `src/app/api/webhooks/route.ts:15`
- Hậu quả (§3.2 · nếu lỗ THẬT): call-site này đi qua cửa mà scanner đánh nhãn thiếu — kẻ ác đi vào một trong ["authn","role","ws"] không bị chặn. Cụ thể: chủ cửa cần đọc file `src/app/api/webhooks/route.ts` xác nhận helper cưỡng chế đủ expectedLocks.
- Khuyến nghị triage: mở door file · nếu 5 helper `checkSystemApi/requireApiKey/checkCrawlApi/checkFeature/checkCron` được gọi ở top-of-handler ⇒ nợ scanner (bump whitelist ở K14z); nếu KHÔNG có gate cưỡng chế ⇒ lỗ THẬT ⇒ D-decision fix.

## `src/components/treasury/ledger/ExpenseLedger.tsx` → `/api/treasury/expense`

- Edge triple: from=`src/components/treasury/ledger/ExpenseLedger.tsx` [component] · kind=`http` · to=`/api/treasury/expense` [api]
- Doors verdict: `helper-under-labeled` · expectedLocks=`["authn","role","ws"]`
- Doors evidence: `src/app/api/treasury/expense/route.ts:31`
- Hậu quả (§3.2 · nếu lỗ THẬT): call-site này đi qua cửa mà scanner đánh nhãn thiếu — kẻ ác đi vào một trong ["authn","role","ws"] không bị chặn. Cụ thể: chủ cửa cần đọc file `src/app/api/treasury/expense/route.ts` xác nhận helper cưỡng chế đủ expectedLocks.
- Khuyến nghị triage: mở door file · nếu 5 helper `checkSystemApi/requireApiKey/checkCrawlApi/checkFeature/checkCron` được gọi ở top-of-handler ⇒ nợ scanner (bump whitelist ở K14z); nếu KHÔNG có gate cưỡng chế ⇒ lỗ THẬT ⇒ D-decision fix.
