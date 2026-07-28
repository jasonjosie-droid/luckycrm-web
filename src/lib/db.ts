import { PrismaClient } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';

// Decimal → number + BigInt → string.
// Reason: Next.js RSC serializer reject non-plain objects khi pass Server → Client Component.
// Prisma Decimal instance = object, BigInt = bigint (không có toJSON mặc định).
// Extension convert TẤT CẢ Prisma query results → plain values, 1 lần cho mọi endpoint.
function toPlain(v: unknown): unknown {
  if (v === null || v === undefined) return v;
  if (v instanceof Decimal) return v.toNumber();
  if (typeof v === 'bigint') return v.toString();
  if (v instanceof Date) return v;
  if (Array.isArray(v)) return v.map(toPlain);
  if (typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const k in v as Record<string, unknown>) out[k] = toPlain((v as Record<string, unknown>)[k]);
    return out;
  }
  return v;
}

const g = globalThis as unknown as { prisma?: ReturnType<typeof makeClient> };

function makeClient() {
  return new PrismaClient({ log: ['error', 'warn'] }).$extends({
    query: {
      $allModels: {
        async $allOperations({ args, query }) {
          const result = await query(args);
          return toPlain(result);
        },
      },
    },
  });
}

export const prisma = g.prisma ?? makeClient();
if (process.env.NODE_ENV !== 'production') g.prisma = prisma;
