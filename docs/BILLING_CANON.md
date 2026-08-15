# BILLING CANON — Chuẩn khái niệm tiền & số liệu LKCRM

> **Mức độ:** ngang `DEPLOY.md`. Mọi tính năng đụng tiền **BẮT BUỘC** đọc file này trước khi viết dòng code đầu tiên.
> **Phiên bản:** **v2.0 · 2026-08-15 · Jason chốt (D31 · D31b · D34 · K8a · K8b).**
>   *Trước đó: v1.0 · 2026-08-06.*
> **Nguồn sự thật:** 2 dump RPC thật đã giải mã và đối chiếu đẳng thức (§2). Không suy diễn, không phỏng đoán.
>
> 🟥 **Khác biệt v2 vs v1** (đọc §9 changelog để rõ):
> - **Total Ads ≡ NetCost** (1 tên, 1 số) — cột `netCostUsd` là canonical, LPP ghi thẳng từ Billing Details Google.
> - **Total Bonus** thay **Nợ chưa trả** — bản chất **khuyến mãi Google đã xác nhận**, KHÔNG phải nợ. Công thức: `Total Ads − Total Pay` (2 vế cùng hệ). Cấm nhãn "chưa bị charge / sẽ phải trả".
> - **§5 CẢNH BÁO CHIA TIỀN v1 hết hiệu lực** — Total Bonus dương KHÔNG có nghĩa "còn nợ, chưa lãi thật". Nó là khuyến mãi Google đã cho, không thu lại.
> - **Bảng Leaderboard 2 trục** (D34): bỏ trục hạn mức Google cấp; bỏ cột `unpaidUsd` (sau D31 ≡ Total Bonus, 1 cột duy nhất).

---

## §0 · Cách dùng file này

| Tình huống | Việc phải làm |
|---|---|
| Thêm widget/tile/cột hiển thị tiền | Đọc §4 (định nghĩa) + §5 (luật ghép hệ). Dùng đúng tên và đúng cột DB. |
| Viết query tổng hợp tiền | Đọc §3 (quy ước dấu) + §6 (cột DB). |
| Đụng sync / parser billing | Đọc §1, §2, §7. |
| Sửa/nâng công thức | Đọc hết. Sửa xong **cập nhật file này trong cùng commit**. |
| Thấy 2 trang lệch số | Đọc §5 trước khi gọi là bug — hai hệ khác nhau lệch nhau là **đúng**. |

**Quy tắc vàng:** file này mô tả *nghiệp vụ*. Nếu code khác file này → **code sai**, không phải file sai. Muốn đổi nghiệp vụ thì đổi file này trước, có ngày + lý do ở §9.

---

## §1 · Nguồn dữ liệu gốc

Mọi con số tiền cấp CID đến từ **một** RPC nội bộ Google Ads:

```
POST https://ads.google.com/aw_billing/_/rpc/TransactionsDetailsService/GetDetails
body.__ar = {"1":{"3":{"1":<ocid>}},"2":"<billingAcctId>","3":{"1":<year>,"2":<month>}}
```

Tham số `(year, month)` ⇒ **RPC trả theo KỲ SAO KÊ THÁNG**, không phải theo ngày. Đây là lý do trục kế toán của toàn hệ thống là **tháng** (xem `[[project_lkcrm_money_principles_v1]]` N2/N3).

### Bản đồ field (đã verify trên dump thật)

| Key | Tên | Đơn vị | Ghi chú |
|---|---|---|---|
| `1` | `{1:year, 2:month}` | — | kỳ sao kê |
| `2` | **startingBalance** | micros | số dư đầu kỳ (= endingBalance kỳ trước) |
| `3` | **endingBalance** | micros | ⚠ KHÔNG phải netCost. Xem §3. |
| `6` | campaigns `[{1:id, 2:name, 3:cost}]` | micros | chi tiết chi tiêu theo campaign |
| `7` | **spendTotal** | micros | tổng chi tiêu quảng cáo (chưa gồm thuế/phí) |
| `10` / `11` | adjustments / **adjustmentTotal** | micros | VD `Overdelivery` (thường âm) |
| `14` / `15` | fees / **feesTotal** | micros | `[{1:label, 2:amount, 3:description}]` |
| `16` | transactions | — | `[{1:text, 2:amountMicros, 21:{y,m,d}}]` |
| `17` | **paymentsTotal** | micros | ⚠ **SỐ ÂM** trong dữ liệu gốc |
| `19` | currency | ISO | VND / KRW / UAH / USD… |

**micros → đơn vị tiền:** chia `1_000_000`. Không làm tròn ở tầng parser.

**Không có field `netCost`** — phải tự tính (§2).

---

## §2 · Đẳng thức nền tảng (BẤT BIẾN)

```
netCost       = spendTotal(7) + otherCost(9) + adjustmentTotal(11) + feesTotal(15)
endingBalance = startingBalance(2) + netCost + paymentsTotal(17)      (paymentsTotal ÂM)
```

🟥 **`root[9]` — SỬA 2026-08-06.** Bản v1.0 của file này ghi `netCost = spend + adj + fees`, **thiếu `root[9]`**. Parser LPP `transactions-details.js:66` cũng đang thiếu. Với CID 462-631-9947 các kỳ 2025-10/11/12: `spendTotal(7) = 0` nhưng `root[9]` = **39.6 / 16.3 / 27.5 triệu VND**. Bỏ sót ⇒ Total Ads = 0, netCost sai, P&L của CID đó thành rác.

**Xác nhận độc lập:** `TransactionsSummaryService/GetSummaries` trả `netCost` **do chính Google tính sẵn** — khớp tuyệt đối với công thức có `root[9]` ở cả 34 kỳ đã đối chiếu (xem §2c).

⚠ Đẳng thức thứ hai **có `startingBalance`**. Bỏ sót nó là lỗi kinh điển — với tài khoản có số dư mang sang, sai lệch bằng đúng số dư đầu kỳ.

### Đối chiếu dump thật #1 — VND, tài khoản **trả trước**

CID `7007082921` · billing `7706733436` · kỳ 2026-05 · nguồn `resource/30-07/s10_subcid_A_billing.txt`

| Thành phần | Giá trị (₫) |
|---|---|
| startingBalance | −258 |
| spendTotal (campaign `R1-Trackdesk`) | 459,680.65 |
| adjustmentTotal (`Overdelivery`) | −0.65 |
| feesTotal (`VAT`) | 37,037 |
| **netCost** | **496,717.00** |
| paymentsTotal (`Manual payment: MoMo e-wallet`) | −500,000 |
| **endingBalance tính ra** | −258 + 496,717 − 500,000 = **−3,541** |
| **endingBalance trong dump (`root[3]`)** | **−3,541** ✅ |

Kiểm chéo carry-forward: ending T4 `−258` = starting T5 · ending T5 `−3,541` = starting T6 ✅

### Đối chiếu dump thật #2 — KRW, tài khoản **ngưỡng (postpay)**

CID `8313974796` · billing `8445312914` · kỳ 2026-06 · nguồn `resource/CURSOR/6.txt`

| Thành phần | Giá trị (₩) |
|---|---|
| startingBalance | 0 |
| spendTotal (campaign `R1-Arcads`) | 100,364 |
| adjustmentTotal | 0 |
| feesTotal | 19,007 = VAT 18,209 + France Regulatory 468 + UK DST 330 |
| **netCost** | **119,371** |
| paymentsTotal (`Threshold charge: Mastercard ••••3619`) | −15,000 |
| **endingBalance tính ra** | 0 + 119,371 − 15,000 = **104,371** |
| **endingBalance trong dump (`root[3]`)** | **104,371** ✅ |

→ Tài khoản này **đang nợ Google 104,371 ₩ = 87.4% nghĩa vụ**. Đây là "trick ngưỡng" hiện ra bằng số thật.

### Đối chiếu bộ 4 CID · `resource/billing resource/` (KRW, 8 kỳ)

Tất cả **8/8 kỳ khớp đẳng thức tuyệt đối**. Bốn ca vận hành khác nhau:

| CID | Kỳ | starting | spend | fees | payments | netCost | ending | Ca |
|---|---|---|---|---|---|---|---|---|
| **217-236-4380** | T6 | 0 | 11,413 | 158 (FR Reg 127 + UK DST 31, **KHÔNG VAT**) | 0 | 11,571 | 11,571 | tiêu, chưa thu |
| | T7 | 11,571 | 0 | 0 | −11,571 `Monthly charge` 01/07 | 0 | **0** | **thu theo tháng** |
| **708-019-2521** | T6 | 0 | 105,043.176341 | 19,893 (VAT 19,058 + FR 561 + DST 274) | −15,000 `Threshold charge` | 124,936 | 109,936 | thu ngưỡng 1 phần |
| | T7 | 109,936 | 0 | 0 | 0 | 0 | **109,936** | **nợ treo, kỳ im lặng** |
| **848-131-2125** | T6 | 0 | 0 | 0 | −30,723 rồi **+30,723** `Payment refunded` | 0 | **0** | **hoàn tiền, account bị huỷ 20/06** |
| | T7 | 0 | 0 | 0 | 0 | 0 | 0 | |
| **854-789-7952** | T6 | 0 | 17,097 | 3,206 (VAT 3,097 + DST 109) | −15,000 `Threshold charge` 25/06 | 20,303 | 5,303 | thu ngưỡng 1 phần |
| | T7 | 5,303 | 0 | 0 | −5,303 `Monthly charge` 01/07 | 0 | **0** | **quét nốt theo tháng** |

`Σ campaigns[].cost === spendTotal` đúng **3/3** CID có chi tiêu (11,413 · 105,043.176341 · 17,097).
Mỗi CID có **đúng 1 campaign** (`R1-Arcads`, `R1-Arcads`, `R1-Savdclothing`) — ủng hộ **INV-1**.

> **Trạng thái xác minh:** VND ✅ · KRW ✅ (5 tài khoản, 8 kỳ). Chưa có mẫu **UAH/USD** — các file `02-08/*billings*.txt` là page-source của `BillingSummaryInfoService`, **RPC khác, không đối chiếu được**.

### §2c · CID 462-631-9947 (VND, 4 năm lịch sử) — 34 kỳ đối chiếu

`GetDetails` 12 kỳ + `GetSummaries` 3 năm (2023/2024/2025). **Đẳng thức đúng 34/34** khi có `root[9]`.

| Kỳ | start | spend(7) | **root[9]** | adj(11) | fees(15) | pay(17) | end |
|---|---|---|---|---|---|---|---|
| 2023-10 | 39,346 | 3,766,189 | 0 | −3,616 | 207,286 | −4,000,000 | 9,205 |
| 2023-11 | 9,205 | 1,863,514 | 0 | 0 | 99,540 | −2,000,000 | −27,741 |
| 2025-10 | −17,256,360 | **0** | **39,624,904** | −624,473 | 2,962,962 | −40,000,000 | −15,292,967 |
| 2025-11 | −15,292,967 | **0** | **16,301,386** | −19 | 1,481,481 | −20,000,000 | −17,510,119 |
| 2025-12 | −17,510,119 | **0** | **27,499,306** | −11 | 1,481,482 | −20,000,000 | −8,529,342 |

`root[8]` đi kèm `root[9]`: `[{1:id, 2:name, 4:amount}]` — ở CID này là `{14453927906, "$$$", …}`. Trong Google UI nó hiện **cùng mục `Campaigns`** với `root[6]` (ảnh tháng 5/2023 thấy 2 dòng: `Act 5 - US` **và** `Account 4.`).
⚠ **Chưa xác định** vì sao Google tách làm 2 nhóm. Điều CHẮC CHẮN: `root[9]` **là chi phí, phải cộng vào netCost**. Ai cần phân biệt phải lấy thêm mẫu.

### §2d · `TransactionsSummaryService/GetSummaries` — GIẢI MÃ ĐỦ

```
Request  __ar = {"1":{"3":{"1":<ocid>}}, "2":"<billingAcctId>", "4":2, "5":<YEAR>}
Response root[1][] = MỘT MẢNG 12 THÁNG:
  { "1":{"1":year,"2":month,"3":1},
    "2": startingBalance,
    "3": endingBalance,
    "4": paymentsTotal,
    "5": netCost        ← GOOGLE TÍNH SẴN
    "6": currency,
    "7","8","9": boolean }
```

**Một lần gọi = trọn một năm.** Kiểm chứng chéo 2025-10: `GetSummaries.netCost = 41,963,393` = `0 + 39,624,904 − 624,473 + 2,962,962` ✅ — đúng bằng công thức có `root[9]`.

| | `GetDetails` | `GetSummaries` |
|---|---|---|
| Tham số | **1 kỳ** (year, month) | **1 năm** |
| Trả về | start · end · spend · root9 · adj · fees · pay · **campaigns · feesBreakdown · transactions · cards** | start · end · pay · **netCost tính sẵn** |
| Dùng khi | cần chi tiết 1 kỳ | cần khung nhiều kỳ / dò kỳ nào có dữ liệu |

⇒ **Chiến lược lấy lịch sử (thay cho vòng lặp N lần `GetDetails`):**
`GetSummaries(year)` → biết ngay tháng nào có phát sinh → chỉ gọi `GetDetails` cho những tháng cần chi tiết. Giảm từ N xuống `1 + k`.

Ba cờ boolean `7/8/9`: kỳ quá khứ = `false,false,true`; kỳ hiện tại (CID 549, T8/2026) = `true,true,false`. **Giả thuyết** `9` = kỳ đã kết thúc — **chưa đủ mẫu để chốt**.

### §2e · Hai loại tài khoản — Google UI đổi NHÃN và ĐẢO DẤU

| | Postpay / ngưỡng | **Prepay / nạp trước** |
|---|---|---|
| Ô đầu trang | **`Balance`** (₩109,936 = **đang nợ**) | **`Available funds`** (₫1 = **còn dùng được**) |
| Ô kế bên | `Next automatic payment` | **`Next auto-reload`** |
| Nút | `Make an optional payment` | **`Add funds`** |
| Dòng đầu tháng | `Balance from <tháng>` | **`Funds from <tháng>`** |
| Dấu trong UI | chi phí **+**, payment **−** | chi phí **−**, payment **+** (ĐẢO) |
| `Ending balance` UI | dương = nợ | dương = còn tiền |

🟥 **Quy ước trong RPC thì BẤT BIẾN cho cả hai loại**: chi phí dương · payment âm · `endingBalance` **âm = còn dư, dương = nợ**. Chỉ có **giao diện** Google đảo dấu khi vẽ cho tài khoản prepay.
⇒ Đọc RPC thì dùng luật §3. **Đừng bao giờ đối chiếu dấu bằng cách nhìn ảnh chụp UI** — sẽ kết luận ngược.

### §2f · Chi tiết bên trong một giao dịch payment

```json
{"1":"Manual payment: Visa ••••6505", "2":"-20000000000000",
 "4":"Visa  • • • • 6505",            ← phương thức thanh toán (FIELD, không phải parse từ text)
 "5":true,                            ← xem B4
 "7":"18518519000000",                ← số tiền TRƯỚC thuế
 "8":[{"1":"VAT","2":"1481481000000","3":"80000"}],   ← 3 = THUẾ SUẤT dạng micros (80000 = 8%)
 "21":{"1":2025,"2":10,"3":7}}        ← ngày
```
`18,518,519 + 1,481,481 = 20,000,000` ✅ · `1,481,481 / 18,518,519 = 8.00%` = đúng VAT Việt Nam.

🟥 **`root[15]` không phải lúc nào cũng là thuế trên CHI TIÊU.** Ở CID 462 (VND, nạp tay), `feesTotal` = **đúng tổng VAT nằm trong các giao dịch nạp tiền** (2025-10: 2 × 1,481,481 = 2,962,962 = `root[15]`). Tức VAT đánh trên **khoản nạp**, không phải trên chi tiêu. Ở CID KRW thì khác. ⇒ **Không suy diễn tỷ lệ thuế; luôn đọc `feesTotal`.**

### Thuật ngữ Google UI ↔ field (đối chiếu ảnh `Billing Summary`)

| Google UI | Field | Ghi chú |
|---|---|---|
| `Balance from <tháng trước>` | `root[2]` startingBalance | |
| `Spend` → `Campaigns` → tên campaign | `root[6]` / `root[7]` | |
| `Adjustments` | `root[10]/[11]` | |
| `Taxes and fees` | `root[14]/[15]` | |
| **`Net cost`** | tính = spend + adj + fees | Google gọi đúng tên này — **dùng nhãn này trong UI LKCRM** |
| `Payments` | `root[17]` | Header tháng hiện **DƯƠNG**, dòng chi tiết hiện **ÂM** |
| **`Ending balance`** = ô `Balance` đầu trang | `root[3]` | Dương = **nợ quá hạn** (banner đỏ *"overdue account balance"*) |
| `Last payment` | — | Google chọn giao dịch payment gần nhất có `amount ≠ 0` |

---

## §3 · Quy ước dấu

| Đại lượng | Dấu gốc từ Google | Chuẩn hoá trong LKCRM |
|---|---|---|
| `spendTotal` | dương | giữ nguyên |
| `feesTotal` | dương | giữ nguyên |
| `adjustmentTotal` | thường âm | giữ nguyên |
| **`paymentsTotal`** | **ÂM** | 🟥 **chuẩn hoá về DƯƠNG tại `lib/sync-upsert.ts`** (Jason chốt 2026-08-06) |
| `endingBalance` | có dấu | giữ nguyên, dấu mang nghĩa ↓ |

### Nghĩa của dấu `endingBalance`

```
endingBalance > 0  →  ĐANG NỢ Google. Đã tiêu, chưa bị charge. = "nợ chưa trả".
endingBalance < 0  →  CÒN DƯ. Đã trả nhiều hơn đã tiêu (tài khoản trả trước).
endingBalance = 0  →  cân bằng.
```

**Nợ chưa trả KHÔNG cần tự tính** — Google đã cho sẵn ở `root[3]`, lưu vào `balanceAmount`.
`Nợ = max(0, balanceAmount)` · `Số dư còn lại = max(0, −balanceAmount)`.

---

## §3b · Các loại giao dịch trong `root[16]` (verified 5 tài khoản)

| Text bắt đầu bằng | Là payment? | Dấu `amount` | Ghi chú |
|---|---|---|---|
| `Threshold charge:` | ✅ | ÂM | thu khi chạm ngưỡng |
| **`Monthly charge:`** | ✅ | ÂM | 🟥 **thu theo chu kỳ tháng, ngày 1 tháng sau.** Google UI hiển thị ở panel `Last payment` |
| `Manual payment:` | ✅ | ÂM | người dùng chủ động trả |
| `Automatic payment:` | ✅ | ÂM | |
| **`Payment refunded:`** | ⚠ | **DƯƠNG** | 🟥 **hoàn tiền** — phá giả định "payment luôn âm" |
| `Threshold charge declined:` | ❌ | 0 | thẻ không đủ tiền |
| `Manual payment cancelled:` | ❌ | 0 | nhiễu, xuất hiện ở 3/5 tài khoản |

🟥 **`paymentsTotal = 0` KHÔNG có nghĩa "chưa trả đồng nào"** — có thể là payment và refund triệt tiêu nhau (CID 848: −30,723 + 30,723 = 0).

🟥 **Không phải kỳ nào cũng có VAT.** CID 217 chỉ có `France Regulatory Operating Cost` + `UK DST Fee`. Tỷ lệ phí/chi tiêu dao động **1.38% → 18.94%** giữa các tài khoản cùng đồng KRW ⇒ logic tách `taxAmount` (VAT) / `feeAmount` (còn lại) **phải chịu được `taxAmount = null` khi `feeAmount > 0`**.

## §3c · Hoàn tiền (`Payment refunded`) — cơ chế đã kiểm chứng

Nghiệp vụ (Jason 2026-08-06): trả trước cho Google → CID bị suspend → **chủ động Cancel/Deactive** → Google hoàn phần chưa tiêu về **đúng thẻ đã trả**. Đây là **tiền về ví**, phải thống kê.

### Bằng chứng — 2 ca, cùng cơ chế

| | CID 848-131-2125 | CID 549-991-3739 |
|---|---|---|
| Đã trả | −30,723 (18/06) | −29,785 (14/07) |
| **Account cancelled as of** | **20/06/2026** | **15/07/2026** |
| Đã hoàn | **+30,723** (28/06) | **+17,885** (23/07) |
| netCost kỳ đó | 0 | 11,900 |
| `paymentsTotal` (ròng) | **0** | **−11,900** |
| Kiểu hoàn | **toàn phần** | **MỘT PHẦN** |
| Khoảng cách cancel → hoàn | **8 ngày** | **8 ngày** |

**Công thức xác minh:** `refund = đã trả − netCost thực tế`
`29,785 − 11,900 = 17,885` ✅ · `30,723 − 0 = 30,723` ✅

### 4 quy tắc rút ra

1. 🟥 **Hoàn một phần là có thật** — Google trả lại đúng phần chưa tiêu, không phải toàn bộ.
2. 🟥 **Ghép payment ↔ refund bằng MÃ GIAO DỊCH**, không phải bằng số tiền. Mã nằm cuối text và **giống hệt nhau ở cả hai dòng**: `P1mO0Quc` (CID 549) · `A76908772502225554` (CID 848). Ghép theo số tiền sẽ trượt ở ca hoàn một phần.
3. 🟥 **Hoàn về đúng thẻ đã trả** (cùng `last4`) ⇒ đối soát ngược về nền tảng VCC khả thi (L-5).
4. 🟥 **`paymentsTotal` là số RÒNG** — đã trừ refund. Nhìn DB không phân biệt được *"chưa trả đồng nào"* với *"trả rồi lấy lại hết"*. Muốn thấy hai vế phải bóc từ `transactions[]`.

### Cảnh báo từ chính Google

Banner sau khi huỷ: *"You may receive a **final charge**, as it can take several days to account for costs that weren't billed before cancellation."*
⇒ Refund **chưa chắc là sự kiện cuối cùng**. Có thể còn một khoản thu bù sau đó. Vòng đời phải chịu được `cancelled → refunded → final charge`.

### Chỗ dữ liệu còn thiếu

- **Ngày huỷ** (`Account cancelled as of ...`) **KHÔNG có trong `GetDetails`** — nó nằm ở trang Billing Summary. Chưa có nguồn RPC đã xác minh.
- `parsers/account.js:10` map **`CANCELLED → SUSPENDED`** ⇒ LKCRM không phân biệt được "bị Google khoá" với "mình chủ động huỷ để lấy tiền về". Không sửa thì **không dựng được hàng đợi chờ hoàn tiền**.
### Ngưỡng cảnh báo (Jason chốt 2026-08-06)

**15 ngày kể từ ngày huỷ** mà chưa thấy dòng `Payment refunded` → cockpit gắn cờ **`Refund due` / "Quá hạn hoàn tiền"**, để người vào Google Ads kiểm tra thủ công. Mẫu quan sát: 8 ngày (2/2 ca) ⇒ 15 ngày ≈ gấp đôi.

### RPC `TransactionsSummaryService/GetSummaries` — mới giải mã một phần

Request khác `GetDetails` ở chỗ **không có tham số (year, month)**:
```
GetDetails   __ar = {"1":{"3":{"1":ocid}},"2":billingAcct,"3":{"1":year,"2":month}}
GetSummaries __ar = {"1":{"3":{"1":ocid,"3":uscid}},"2":billingAcct,"4":3,"6":1}
                                                              ↑ 4 và 6 thay cho kỳ
```
Response:
```
root[1][] = tóm tắt mỗi kỳ  {1:{y,m}, 2,3,4,5 (số), 6:currency, 7,8,9 (boolean)}
root[3][] = khối kế toán mỗi kỳ, DÙNG ĐÚNG BỘ KHOÁ CỦA GetDetails
            {1:{y,m}, 2,3,7,9,11,13,15,17,19}
```

🟥 **Chưa dùng làm căn cứ được.** Capture hiện có chỉ trả **1 kỳ (T8/2026) và toàn số 0** ⇒ không chứng minh được nó lấy được nhiều kỳ, và không suy ra được ý nghĩa của `2/3/4/5` ở `root[1]` hay 3 cờ boolean. Cần thêm 1 capture ở CID **có dữ liệu nhiều tháng** trước khi kết luận có thay được vòng lặp `GetDetails` hay không.

## §4 · ĐỊNH NGHĨA CHỈ SỐ (canonical)

| Tên hiển thị | Định nghĩa | Công thức | Cột DB |
|---|---|---|---|
| **Total Ads** | 🟥 **v2 · K8a (D31 · 2026-08-14 · Jason L19)** — **≡ NetCost** trong billing details Google Ads. 1 tên, 1 số. | `netCost = spend(7) + otherCost(9) + adjustment(11) + fees(15)` — **giữ đủ 4 vế trong phép cộng**, chỉ bỏ Tax & Fee khỏi *bề mặt* hiển thị. | `netCostUsd` (canonical). Cột `spendTotalUsd + otherCostUsd` vẫn ghi nhưng KHÔNG dùng làm nguồn Total Ads. |
| **Tax & Fee** | VAT + DST + Regulatory… | `feesTotal` | `feesTotalUsd`; tách VAT → `taxAmount`, còn lại → `feeAmount` |
| **Nghĩa vụ phải trả** (netCost) | Tổng phải trả Google kỳ này | 🟥 `spend + otherCost + adjustment + fees` (đủ 4 vế §2 · C1 chốt 2026-08-06). Trước C1 code bỏ `adjustment` → lệch đúng bằng `adjustment` (thường ÂM: Overdelivery ⇒ netCost bị đẩy CAO hơn thực + ROI dồn tích thấp hơn thực). | `netCostUsd` (raw column KHÔNG được dashboard đọc — dashboard tự tính lại từ `totalAds + adjustmentTotalUsd + tax + fee` để đảm bảo cùng công thức 4 vế) |
| **Total Pay** | Tổng payment **đã settled** (tiền THẬT đã trả) | `abs(paymentsTotal)` | `paymentsTotalUsd` — **nguồn độc lập, KHÔNG suy ra từ Total Ads** |
| **Total Bonus** 🟥 **v2** | **v2 · K8b (D31b · 2026-08-14 · Jason L7)** — Google **KHUYẾN MÃI** đã xác nhận. KHÔNG phải nợ, KHÔNG cần trích lập. | `Total Ads − Total Pay` — 2 vế cùng hệ luỹ kế. Trước v2 gọi "Nợ chưa trả" tính bằng `Σ max(0, balanceAmountUsd)` per CID — vẫn cho CÙNG SỐ (§4b bằng chứng đại số) nhưng bản chất khác hoàn toàn. | tính · nguồn 2 cột: `netCostUsd − paymentsTotalUsd` |
| **Nạp thẻ VCC** | Deposit vào nền tảng VCC. **KHÔNG** phải Total Ads. | — | chưa có; thuộc **L-5 đối soát VCC** |
| **CPC (Ads)** | Giá thật mỗi click | `Total Ads ÷ Clicks` | tính |
| **CPC (Pay)** | Giá tiền mặt mỗi click | `Total Pay ÷ Clicks` | tính |
| **EPC** | Thu về mỗi click. **CHỈ MỘT chỉ số** — không có biến thể theo Ads/Pay vì công thức không chứa chi phí. | `Hoa hồng kỳ ÷ Clicks` | tính |
| **Biên/click phát sinh** | Dùng cho **quyết định scale** | `EPC − CPC(Ads)` | tính |
| **Biên/click tiền mặt** | Dùng cho **quyết định dòng tiền** | `EPC − CPC(Pay)` | tính |
| **ROI dồn tích** | Hiệu quả thật của kỳ | `Hoa hồng kỳ ÷ netCost` | tính |
| **ROI tiền mặt** | Hoàn vốn trên tiền thật đã bỏ | `Hoa hồng đã nhận ÷ Total Pay` | tính |
| **Accrual P&L** | Lãi theo kỳ phát sinh | `Hoa hồng kỳ − netCost − gatewayFee − opCost` | tính |
| **Cash P&L** | Lãi theo tiền thật. **Dùng để chia tiền (N4)** | `Hoa hồng đã nhận − Total Pay − gatewayFee − opCost` | tính |

### Lọc kỳ cho "Hoa hồng đã nhận" (Jason chốt: phương án B)

```
earnedMonth ∈ kỳ đang xem   AND   status = 'RECEIVED'
```
**Không** lọc theo `receivedAt`. Lý do: giữ mọi con số trên cùng một trục `earnedMonth` (N2), nên Cash và Accrual so sánh được trực tiếp.

---

## §4b · "Nợ chưa trả" — vì sao PHẢI đọc `balanceAmount`, cấm tự tính

Có hai cách, chúng **không tương đương**:

```
Cách A (ĐÚNG)  : Σ max(0, balanceAmountUsd)        — cộng nợ từng CID
Cách B (SAI)   : max(0, Σ netCost − Σ totalPay)    — lấy tổng trừ tổng
```

**Bằng chứng 1 · CID 708-019-2521, kỳ T7/2026** — kỳ không hoạt động:
```
netCost T7 = 0 · payments T7 = 0 · balance = 109,936 ₩
Cách B → max(0, 0 − 0) = 0        ❌ mất trắng khoản nợ 109,936
Cách A → max(0, 109,936) = 109,936 ✅
```
`GoogleAdsAccount` chỉ giữ **ảnh chụp kỳ mới nhất**. Kỳ mới nhất im lặng thì Cách B ra 0, trong khi nợ mang sang vẫn còn nguyên. Ảnh Google xác nhận: banner đỏ *"overdue account balance"*, ô `Balance ₩109,936`.

**Bằng chứng 2 · triệt tiêu chéo.** Cách B lấy `max(0, ·)` ở cấp tổng nên CID còn dư che mất CID đang nợ:
```
CID-1 nợ +5,000 · CID-2 dư −5,000
Cách A → 5,000 + 0 = 5,000  ✅   Cách B → max(0, 0) = 0  ❌
```

**Bằng chứng 3 · bỏ sót số dư mang sang.** CID VND (§2): Cách A −3,541 · Cách B −3,283 — lệch đúng `startingBalance` 258.

**Dự phòng khi `balanceAmount` NULL** (CID chưa sync billing): rơi về `max(0, netCost − totalPay)` **của chính hàng đó**, và đánh dấu hàng là "ước tính". Không bao giờ rơi về công thức ở cấp danh mục.

### Tỷ lệ nợ — mẫu số phải cùng hệ với tử số

```
unpaidRatioPct = 100 × unpaid / (unpaid + totalPay)
```
**KHÔNG** chia cho `netCost` của kỳ. Lý do: sau khi `unpaid` đọc từ `balanceAmount` thì nó là **số dư luỹ kế** (gồm nợ mang sang), còn `netCost` là **chi phí một kỳ** — chia nhau là lệch hệ. Hậu quả đo được: kỳ im lặng (`netCost = 0`) mà đang nợ 109,936 → tỷ lệ ra **0%**, vòng tròn rỗng trong khi thực tế nợ 100%.

Ở **cấp một hàng đang nợ**, mẫu số này rút gọn thành `startingBalance + netCost` = **tổng nghĩa vụ tích luỹ tới cuối kỳ** — hoàn toàn cùng hệ với tử số. Kiểm chứng CID 708: T6 `109,936 / 124,936`, T7 `109,936 / 109,936` ✅.

⚠ **Sắc thái ở cấp danh mục:** hàng đang **còn dư** đóng góp `totalPay` vào mẫu số nhưng `0` vào tử số (do `max(0, ·)`), nên tỷ lệ toàn danh mục **thấp hơn** tỷ lệ của riêng nhóm CID đang nợ. Đây là **thiên lệch an toàn** (không thổi phồng nợ) và không che con số tuyệt đối. Muốn tỷ lệ của riêng nhóm đang nợ thì phải lọc `balanceAmountUsd > 0` trước khi cộng mẫu số — chưa làm ở v1.

🟥 Con số để hành động luôn là **`Nợ chưa trả` tuyệt đối**. Phần trăm chỉ để vẽ vòng tròn.

## §4c · Hoàn tiền — định nghĩa chỉ số (Jason chốt 2026-08-06)

### Ba con số, hiển thị đủ cả ba

| Tên | Công thức | Dùng để |
|---|---|---|
| **Đã trả gộp** | `Σ |amount|` của giao dịch payment mang dấu **ÂM** | 🔴 **hạn mức thẻ VCC** — thẻ bị trừ thật số này |
| **Đã hoàn** | `Σ amount` của giao dịch payment mang dấu **DƯƠNG** (`Payment refunded`) | dòng tiền quay về + đối soát VCC |
| **Thực trả (ròng)** | `Đã trả gộp − Đã hoàn` = `|paymentsTotal|` | **P&L** — đây là `Total Pay` ở §4 |

Hiển thị: **3 cột ở trang chi tiết CID**; bảng tổng hợp cockpit có thể rút còn `Thực trả` + `Đã hoàn`.

### "Chờ hoàn (ước tính)" — và một quan hệ đẹp

```
Chờ hoàn (ước tính) = max(0, −endingBalance)   CHỈ tính cho CID trạng thái CANCELLED
```

Chứng minh: `end = start + netCost + payments`, với `payments = −(gộp − hoàn)`
⇒ `−end = (gộp − hoàn) − netCost − start` = **đúng phần đã trả mà chưa tiêu**.

Kiểm chứng CID 549: trước khi hoàn `29,785 − 0 − 11,900 = 17,885` ✅ đúng bằng số Google hoàn về sau.
CID 848: `30,723 − 0 − 0 = 30,723` ✅.

⇒ **Với CID đã huỷ, "số dư còn lại" CHÍNH LÀ "tiền chờ hoàn".** Cùng một con số, đổi tên theo trạng thái tài khoản. Không cần cột mới trong DB.

### Xử lý kế toán — **Cách A + ô ước tính riêng** (Jason chốt)

- 🟥 **KHÔNG** ghi khoản chờ hoàn vào P&L. `Total Pay` giữ nguyên là số ròng, tự đúng khi tiền về.
- 🟥 **KHÔNG** đưa vào tiền chia Founder (nhất quán N4 — chỉ chia tiền đã nhận).
- ✅ Hiện **một ô riêng `Chờ hoàn (ước tính)`** cạnh Cash P&L, nhãn ghi rõ **ước tính**, không cộng vào bất kỳ tổng nào.

Lý do không chọn ghi thẳng vào P&L: Google cảnh báo *"You may receive a **final charge** … costs that weren't billed before cancellation"* ⇒ `netCost` còn có thể tăng sau khi huỷ ⇒ ước tính có thể cao hơn thực nhận ⇒ ghi vào sổ sẽ thành **lãi khống** phải đảo bút toán.

### Cờ `Refund due` — quá hạn hoàn tiền

`trạng thái = CANCELLED` **và** `Chờ hoàn (ước tính) > 0` **và** `số ngày kể từ ghi nhận huỷ ≥ 15`
→ cockpit gắn cờ **`Refund due` / "Quá hạn hoàn tiền"**, nhắc người vào Google Ads kiểm tra.

Mẫu quan sát: 8 ngày (2/2 ca). 15 ngày ≈ gấp đôi.

⚠ **`cancelledAt` chưa có nguồn RPC đã xác minh.** Ngày huỷ hiển thị trên trang Billing Summary (*"Account cancelled as of July 15, 2026"*) nhưng **không có trong `GetDetails`**. Giải pháp tạm: LPP thôi gộp `CANCELLED → SUSPENDED` (`parsers/account.js:10`), LKCRM ghi **lần đầu quan sát thấy trạng thái CANCELLED**. Nhãn phải là **"ghi nhận huỷ từ"**, KHÔNG phải "ngày huỷ" — vì CID huỷ trước khi LKCRM theo dõi sẽ cho ngày trễ hơn thực tế.

## §5 · LUẬT GHÉP HỆ (vi phạm = số vô nghĩa)

> 🟥 **Tử số và mẫu số phải cùng một hệ.**

| Hệ | Doanh thu | Chi phí |
|---|---|---|
| **Dồn tích (accrual)** | Hoa hồng kỳ (mọi status) | `netCost` |
| **Tiền mặt (cash)** | Hoa hồng `RECEIVED` | `Total Pay` |

Ví dụ vi phạm điển hình: `Hoa hồng kỳ ÷ Total Pay`. Với dump KRW ở §2, tỷ số này phóng đại **7.9 lần** so với ROI dồn tích, chỉ vì Google chưa charge. Ai nhìn con số đó để tăng ngân sách sẽ đốt tiền.

### Hai P&L trái dấu là BÌNH THƯỜNG

Khi nợ chưa trả lớn, Cash P&L có thể **dương** trong khi Accrual P&L **âm**. Đây không phải bug — đây là bản chất trick ngưỡng.

🟥 **v1 · CẢNH BÁO CHIA TIỀN HẾT HIỆU LỰC ở v2** — bỏ chú thích "còn nợ ⇒ chưa lãi thật".
Nguyên nhân: **D31b · K8b · 2026-08-14** — chênh `Total Ads − Total Pay` là **Total Bonus** = khuyến mãi Google đã xác nhận, KHÔNG phải khoản còn phải trả. Cash P&L dương KHÔNG bị "ngậm nợ ẩn"; không cần trích lập; không cần hiện Total Bonus cạnh Cash P&L như "cảnh báo".

Giữ đoạn dưới để tra lịch sử:
> ~~🟥 **Cảnh báo chia tiền (bắt buộc hiển thị):** Cash P&L dương khi còn nợ **không phải lãi thật** — CID sống tiếp thì khoản nợ sẽ bị thu. Chỉ phần CID chết/khoá vĩnh viễn mới hoá thành lãi.~~
>
> ~~**Chốt 2026-08-06:** **không trích lập** (0%). Chỉ hiển thị cảnh báo + số "Nợ chưa trả" ngay cạnh Cash P&L ở mọi màn chia tiền. Công thức P&L **không đổi**.~~

---

## §6 · Bản đồ cột DB

`GoogleAdsAccount` (ảnh chụp kỳ mới nhất) · `AccountStatementPeriod` (lịch sử theo kỳ, **không bị ghi đè**)

| Khái niệm | Native | USD đóng băng |
|---|---|---|
| Total Ads | `spendTotal` | `spendTotalUsd` |
| Tax & Fee | `feesTotal` | `feesTotalUsd` |
| VAT tách riêng | `taxAmount` | `taxAmountUsd` |
| Phí khác (DST/Regulatory) | `feeAmount` | `feeAmountUsd` |
| Điều chỉnh | `adjustmentTotal` | `adjustmentTotalUsd` |
| Total Pay | `paymentsTotal` | `paymentsTotalUsd` |
| Nợ / số dư | `balanceAmount` | `balanceAmountUsd` |
| Số dư đầu kỳ | `startingBalance` | `startingBalanceUsd` |
| netCost | — | `netCostUsd` |
| Kỳ | `periodYear` / `periodMonth` | — |

**Tỷ giá:** `convRateUsd` + `convRateAt` — **đóng băng tại thời điểm ghi**, theo kỳ phát sinh (N5). Không bao giờ tính lại tỷ giá khi hiển thị.

**Lịch sử:** `GoogleAdsAccount` bị ghi đè mỗi lần sync. Muốn số liệu theo kỳ cũ → đọc `AccountStatementPeriod`. Hàng có `closedAt != null` là **đã đóng sổ — cấm ghi đè** (N3).

---

## §7 · Bẫy đã biết

| # | Bẫy | Hậu quả nếu dính |
|---|---|---|
| B1 | **`paymentsTotal` âm ở nguồn** | Tổng ra số âm → mọi tỷ số đảo dấu, `Math.max(0, …)` nuốt mất thành 0 |
| B2 | **Bỏ `startingBalance` khỏi đẳng thức balance** | Sai đúng bằng số dư mang sang; tài khoản mới không lộ, tài khoản cũ lệch nặng |
| B3 | **VAT đếm 2 nơi** | `feesTotal` (root15) **và** `transactions[].8` là **cùng một khoản**. Cộng cả hai = nhân đôi thuế. **Chỉ dùng `feesTotal`.** |
| **B15** 🔴 | **Bỏ sót `root[9]` khi tính netCost** | Ca nặng nhất đã thấy: CID 462 kỳ 2025-10 có `spendTotal = 0` nhưng `root[9] = 39.6 triệu ₫`. Bỏ sót ⇒ Total Ads = 0, netCost thiếu 39.6 triệu, mọi P&L của CID đó vô nghĩa. Đang dính ở `transactions-details.js:66` **và** ở bản v1.0 của chính file này. |
| **B16** | **Đối chiếu dấu bằng ảnh chụp UI** | Google UI **đảo dấu** cho tài khoản prepay (chi phí âm, payment dương) và đổi nhãn `Balance` → `Available funds`. RPC thì bất biến. Nhìn UI để suy ra dấu trong DB = kết luận ngược. Xem §2e. |
| B4 | **Field `16[].5` KHÔNG phải cờ success** | Dump KRW: `Threshold charge` thành công mang `5:false`. Dump VND: `Manual payment` thành công mang `5:true`. Phân loại **bằng regex trên text** (`declined\|cancelled\|failed`), như parser hiện tại. |
| B5 | **Hardcode tỷ lệ thuế** | VND 8.06% vs KRW 18.94% trên cùng công thức. Luôn đọc `feesTotal`. |
| B6 | **Suy ra Total Pay từ Total Ads** | Hai đại lượng độc lập. Suy ra = triệt tiêu công thức, `optimizedBudget` ra 0 vĩnh viễn. |
| B7 | **`totalPay` trùng tên bên Payroll** | `lib/payroll.ts`, `payroll/PayrollClient.tsx`, `api/payroll/[id]/route.ts` có biến `totalPay` = **LƯƠNG nhân viên**. 🟥 Rename hàng loạt sẽ hỏng bảng lương. **DENY-LIST.** |
| B8 | **Payment declined** | Giao dịch bị từ chối có `amount = 0` nên **đã tự loại** khỏi `paymentsTotal`. Không cần lọc thêm. |
| B9 | **Trộn kỳ ngày với kỳ tháng** | RPC trả theo tháng. Preset khung thời gian theo ngày (Hôm nay/7N/30N) **chỉ tin cột chi tiêu**; cột hoa hồng/P&L chỉ đúng ở preset trùng biên tháng. |
| B10 | **Lọc/sắp xếp theo `balanceAmount` mà quên dấu** | `balanceAmount` = `endingBalance`, **âm = còn dư**. Điều kiện kiểu `balanceAmountUsd < 10` để bắt "sắp hết tiền" sẽ **gắn cờ nhầm** mọi tài khoản trả trước còn dư nhiều, và **bỏ sót** tài khoản ngưỡng đang nợ. Luôn kẹp `>= 0` trước khi so ngưỡng thấp. Đã dính tại `app/(dash)/cid-risk/page.tsx:69` (xem `plans/20260806-money-hotfix/PLAN.md` BUG-3). |
| B12 | **`Monthly charge` không được nhận là payment** | `transactions-details.js` `TX_TYPE_RE` + `paymentTypes` thiếu → `lastPayment = null` dù Google UI hiển thị *"Last payment · Jul 1 · ₩11,571 · Monthly charge"*. Dính 2/5 tài khoản đã kiểm. |
| B13 | **`Payment refunded` mang amount DƯƠNG** | `classifyTx` gán `type='Payment'`, `success=true` ⇒ refund có thể lọt vào `lastPayment`. Và khoản đã bị hoàn vẫn bị coi là "đã trả". Phải loại `amount > 0` khỏi ứng viên `lastPayment`, và đánh dấu payment gốc là **đã hoàn** khi tìm được refund cùng mã giao dịch. |
| B14 | **Tính "Nợ chưa trả" bằng `netCost − totalPay`** | Sai ở 3 tình huống độc lập — xem §4b. Luôn đọc `balanceAmount`. |
| B11 | **Nhãn "Số dư" hiển thị thô** | Cả LPP Account List lẫn LKCRM `/accounts` đang hiện `balanceAmount` nguyên dấu ⇒ tài khoản khoẻ hiện số **âm**, dễ đọc nhầm là lỗi. Hiển thị nên tách chữ: `còn dư $X` / `nợ $X`. |

---

## §8 · Checklist khi thêm tính năng đụng tiền

- [ ] Chỉ số mới có tên trong §4 chưa? Chưa có → thêm vào §4 **trước khi** code.
- [ ] Tử/mẫu cùng hệ (§5)?
- [ ] Dùng cột USD đóng băng, không tính tỷ giá lúc render?
- [ ] Query đi qua `visibleAccountsFilter` (multi-tenant)?
- [ ] Kỳ đã đóng sổ (`closedAt`) có bị ghi đè không?
- [ ] Nếu hiển thị Cash P&L → có kèm "Nợ chưa trả" + cảnh báo (§5)?
- [ ] Có chạm file nào trong deny-list B7 không?
- [ ] Nhãn hiển thị khớp §4 (không tự đặt tên mới cho cùng khái niệm)?
- [ ] Cập nhật §9 changelog + `src/content/explain/billing-canon.mdx` nếu đổi định nghĩa?

---

## §9 · Sổ quyết định

| Ngày | Quyết định | Người chốt |
|---|---|---|
| 2026-08-05 | N1–N5: kế toán dồn tích, cửa sổ 2 tháng, 2 cột lãi, tỷ giá đóng băng | Jason |
| 2026-08-06 | **Total Ads = `spendTotal`** (không phải `netCost`, không phải tiền nạp thẻ) | Jason |
| 2026-08-06 | **Total Pay = payment settled**, nguồn độc lập `paymentsTotal` | Jason |
| 2026-08-06 | **Chuẩn hoá dấu `paymentsTotal` về dương tại `lib/sync-upsert.ts`** (LKCRM, không phải LPP) | Jason |
| 2026-08-06 | **Cash P&L lọc theo `earnedMonth ∈ kỳ AND status='RECEIVED'`** (không theo `receivedAt`) | Jason |
| 2026-08-06 | **Không trích lập nợ treo (0%)** — chỉ cảnh báo | Jason |
| 2026-08-06 | EPC là **một** chỉ số; cái tách đôi là **biên/click** | Jason |
| 2026-08-06 | **"Nợ chưa trả" = `Σ max(0, balanceAmountUsd)` theo từng CID** — cấm tính `netCost − totalPay` (§4b, 3 bằng chứng từ bộ 4 CID) | dữ liệu quyết định |
| 2026-08-06 | Bổ sung §3b bảng loại giao dịch · B12 `Monthly charge` · B13 `Payment refunded` · B14 | dữ liệu quyết định |
| 2026-08-06 | 🔴 **`netCost` phải cộng `root[9]`** — canon v1.0 và parser LPP đều thiếu. 34/34 kỳ xác nhận + `GetSummaries.netCost` đối chứng độc lập (§2c/§2d) | dữ liệu quyết định |
| 2026-08-06 | **`Total Ads` = `spendTotal(7) + otherCost(9)`** — gộp | **Jason** |
| 2026-08-06 | §2e hai loại tài khoản (prepay/postpay) · §2f nội dung transaction · B15 · B16 | dữ liệu quyết định |
| **2026-08-14** | 🟥 **D31 · Total Ads ≡ NetCost** — 1 tên 1 số, cột `netCostUsd` canonical (LPP ghi thẳng từ Billing Details). Bỏ Tax & Fee khỏi bề mặt nhưng GIỮ trong phép cộng. | **Jason (L5)** |
| **2026-08-14** | 🟥 **D31b · "Nợ chưa trả" ĐỔI thành "Total Bonus"** — bản chất là **khuyến mãi Google đã xác nhận**. Cấm nhãn "chưa bị charge / sẽ phải trả". Cấm cộng vào doanh thu/P&L (double-count). | **Jason (L7)** |
| **2026-08-14** | 🟥 **D34 · Leaderboard 2 trục** — Total Commissions (mặc định sort) + Total Bonus. Bỏ trục hạn mức Google cấp; bỏ cột `unpaidUsd` (sau D31 ≡ Total Bonus). | **Jason (L11)** |
| **2026-08-15** | K8a lõi shipped (`20d5b53`) — schema `BillingSnapshot.netCostUsd`, writer sync-upsert, period-diff pathway D31, formulas `totalAds()≡netCost()`. Migration APPLIED prod. | ship K8a |
| **2026-08-15** | K8b bề mặt shipped — quét 21 hit "Nợ chưa trả" → "Total Bonus"; rename `thresholdAdvantageUsd → totalBonusUsd`; leaderboard 3→2 trục; chuyển 2 consumer accrual (net-profit + total-ads) sang đường D31; §5 cảnh báo chia tiền v1 hết hiệu lực; MDX + memory `money_principles` mark hết hiệu lực. `total-pay` **KHÔNG đụng** — trộn hệ, xếp khối K10 riêng vì cần schema `BillingSnapshot.paymentsTotalUsd`. | ship K8b |

---

## §10 · Liên quan

- `docs/pandora/` · `plans/20260805-pandora/DEBTS/L4-accrual.md` (dồn tích) · `L5-vcc-recon-ledger.md` (đối soát VCC — **chưa build**) · `L6-surface-hidden-data.md`
- `src/lib/dashboard/compute-metrics.ts` — nơi công thức sống
- `src/lib/sync-upsert.ts` — nơi chuẩn hoá dấu
- `lucky-player-ext/src/lib/parsers/transactions-details.js` — parser nguồn
- `src/content/explain/billing-canon.mdx` — bản rút gọn cho người dùng cuối (nút `?`)
