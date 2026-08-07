// money-backlog · M8 (2026-08-07) — Scheduler in-process (nodejs runtime only).
//
// File này CHỈ được nạp qua dynamic import từ src/instrumentation.ts trong
// nhánh NEXT_RUNTIME === 'nodejs'. Chứa Prisma-backed dispatcher — nếu import
// trực tiếp ở top-level của instrumentation.ts thì webpack sẽ kéo child_process
// vào edge bundle và next build sẽ vỡ.
//
// Cơ chế:
//   - setInterval mỗi SCHEDULER_INTERVAL_MS (mặc định 60_000ms).
//   - Cờ `registered` module-level: gọi startScheduler() 2 lần chỉ 1 interval.
//   - Cờ `running` module-level: lượt trước còn chạy → lượt sau skip.
//   - try/catch/finally: LỖI TUYỆT ĐỐI KHÔNG được làm sập tiến trình web.
//   - handle.unref?.() để interval không giữ tiến trình sống lúc shutdown.
//   - Log gọn: chỉ khi có job chạy hoặc lỗi. KHÔNG log mỗi phút.
//   - Chống chạy trùng đa tiến trình: đã có sẵn trong tickJobs()
//     (dispatcher.ts:176-185 · updateMany nguyên tử).

import { tickJobs } from '@/lib/cron/dispatcher';

let registered = false;
let running = false;

export async function startScheduler(): Promise<void> {
  if (registered) return;
  registered = true;

  const intervalMs = Number(process.env.SCHEDULER_INTERVAL_MS) || 60_000;

  console.log(`[scheduler] armed · interval=${intervalMs}ms · pid=${process.pid}`);

  const handle = setInterval(async () => {
    if (running) {
      console.log('[scheduler] previous tick still running · skipping');
      return;
    }
    running = true;
    try {
      const res = await tickJobs();
      if (res.triggered.length > 0 || Object.keys(res.errors).length > 0) {
        console.log(`[scheduler] tick · triggered=${res.triggered.join(',') || 'none'} · errors=${JSON.stringify(res.errors)}`);
      }
    } catch (err) {
      // M8-b (2026-08-07) · `.message` có thể là chuỗi RỖNG (Prisma throw
      // error có .message='', hoặc throw new Error() không truyền), hoặc
      // undefined (throw non-Error như string/số). Bằng chứng thật: lần
      // Jason chạy thử `[scheduler] tick threw ·` không có nội dung nào.
      // Fallback dùng `||` (KHÔNG `??`) để chuỗi rỗng CŨNG rơi xuống
      // String(err) — `??` chỉ bắt null/undefined nên bỏ sót đúng ca đang hỏng.
      const e = err as { name?: string; code?: string; message?: string };
      console.error(
        `[scheduler] tick threw · ${e?.name ?? 'Error'} · code=${e?.code ?? '-'} · ${e?.message || String(err)}`,
      );
    } finally {
      running = false;
    }
  }, intervalMs);

  handle.unref?.();
}
