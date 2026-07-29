// Serialized<T> — TypeScript type helper mapping Prisma runtime shape after
// db.ts extension (Decimal → number, BigInt → string, Date preserved).
//
// Usage:
//   const rows = serialize(await prisma.googleAdsAccount.findMany(...));
//   // rows: type now shows number instead of Decimal, satisfies Client Component props
//
// Runtime: no-op cast (db.ts extension already did conversion). Compile-time:
// TS sees Serialized<T> so all comparisons/arithmetic/prop-pass work naturally.
//
// Alternative (not chosen for MVP-CUT): wrap prisma export itself with a
// serialized-view. Would require deep type surgery on PrismaClient. Verbose.
// Point-of-use serialize() is minimal touch.
//
// Adopt this in P2.F.2 across affected pages, then flip
// next.config.mjs { typescript.ignoreBuildErrors: false } back to strict.

import type { Decimal } from '@prisma/client/runtime/library';

// prettier-ignore
export type Serialized<T> =
  T extends Decimal ? number :
  T extends bigint ? string :
  T extends Date ? Date :
  T extends null ? null :
  T extends undefined ? undefined :
  T extends (infer U)[] ? Serialized<U>[] :
  T extends object ? { [K in keyof T]: Serialized<T[K]> } :
  T;

/** No-op runtime cast — TS sees serialized shape.  */
export function serialize<T>(v: T): Serialized<T> {
  return v as unknown as Serialized<T>;
}
