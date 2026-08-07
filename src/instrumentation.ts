// money-backlog · M8 (2026-08-07) — Next 15 instrumentation entry.
//
// KHÔNG chứa logic thực — chỉ điều phối. Toàn bộ scheduler (Prisma + setInterval)
// nằm trong ./instrumentation-node.ts để Next chỉ bundle nhánh nodejs runtime.
//
// Pattern chính thức: https://nextjs.org/docs/app/api-reference/file-conventions/instrumentation
//   > You can import files with Node.js-specific APIs by conditionally importing
//   > them from register.
//
// QUAN TRỌNG · Vì dự án có `src/middleware.ts` (edge runtime mặc định), Next
// build instrumentation.ts cho CẢ nodejs + edge bundle. Dynamic import phải
// nằm BÊN TRONG nhánh `process.env.NEXT_RUNTIME === 'nodejs'` (positive) để
// webpack DefinePlugin thay thế thành hằng compile-time và dead-code
// eliminate cả nhánh khi build edge bundle. Nếu dùng early-return pattern
// (`if (NEXT_RUNTIME !== 'nodejs') return; ... await import(...)`) thì webpack
// KHÔNG tree-shake được `await import` phía sau → edge bundle bị kéo Prisma →
// `Module not found: 'child_process'` (đã tái hiện · commit 2026-08-07).

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    if (process.env.SCHEDULER_DISABLED === '1') {
      console.log('[scheduler] disabled via SCHEDULER_DISABLED=1');
      return;
    }

    const isProd = process.env.NODE_ENV === 'production';
    const force = process.env.SCHEDULER_FORCE === '1';
    if (!isProd && !force) return;

    const mod = await import('./instrumentation-node');
    await mod.startScheduler();
  }
}
