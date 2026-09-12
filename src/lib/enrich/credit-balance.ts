// K-TRAFFIC-V2-α · D389 (2026-09-11) — credit balance cache (in-memory, 30s TTL).
// Consumer γ hoặc β `/verify` endpoint có thể đọc lastKnown balance để render UI.
// KHÔNG poll /credits/balance ở đây · echo từ mọi paid response (§3.2 mapping).
// Independent of throttle.ts — no fetch, pure cache getter/setter.

const TTL_MS = 30_000;
let cache: { value: number; ts: number } | null = null;

export function recordCreditBalance(remaining: number) {
  if (!Number.isFinite(remaining) || remaining < 0) return;
  cache = { value: remaining, ts: Date.now() };
}

export function getLastKnownBalance(): number | null {
  if (!cache) return null;
  if (Date.now() - cache.ts > TTL_MS) return null;
  return cache.value;
}

export function __resetCreditBalanceForTests() {
  cache = null;
}
