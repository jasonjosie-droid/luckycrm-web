// §HF-3 · HF-ACCOUNT-SET-PARITY (28/08) — DI DỜI từ dashboard/query-timeout.ts
// sang nhà chung src/lib/query/. Nội dung nguyên bản; chỉ đổi đường dẫn
// import của consumer (dashboard/fetch-data.ts + cockpit/fetch-data.ts +
// take-with-warn.ts cùng nhà).
//
// Dashboard v1 Phase B · per-query timeout wrapper (patch P15).
// Wraps a Prisma callback in a mini-transaction that sets a session-scoped
// statement_timeout. SET LOCAL is bounded to the enclosing txn so it never
// leaks into LPP sync or other long-running writes.
//
// Overhead: one extra roundtrip per query (~1-2ms). At 11 parallel dashboard
// reads this is ~15-20ms wall-clock — acceptable per PLAN §6.B.1.

import 'server-only';
import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '../db';

const DEFAULT_TIMEOUT_MS = 10_000;

type TxClient = Omit<PrismaClient, '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'>;

export async function withTimeout<T>(
  callback: (tx: TxClient) => Promise<T>,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SET LOCAL statement_timeout = ${Math.max(1000, timeoutMs)}`);
    return callback(tx as unknown as TxClient);
  });
}

// Convenience wrapper that swallows Prisma statement-timeout errors and returns
// a fallback value. Used at widget-level so one slow query cannot black-hole
// the whole dashboard render.
export async function withTimeoutFallback<T>(
  callback: (tx: TxClient) => Promise<T>,
  fallback: T,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<T> {
  try {
    return await withTimeout(callback, timeoutMs);
  } catch (err) {
    const code = (err as Prisma.PrismaClientKnownRequestError | undefined)?.code;
    const msg = (err as Error | undefined)?.message ?? '';
    if (code === 'P2024' || /statement timeout|canceling statement/i.test(msg)) {
      return fallback;
    }
    throw err;
  }
}

export type { TxClient };
