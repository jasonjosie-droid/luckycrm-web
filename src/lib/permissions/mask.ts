// §K6-β3-a · D170 · D175 · D202 · D203 — foundation gom mask 1 nguồn thuần.
//
// Hàm thuần I/O-free: mask 1 hàng bằng cách null các field trong danh sách
// khi visible=false, trả object mới (immutable) khi mask, trả nguyên input khi
// visible=true. KHÔNG đọc hasPermission — caller quyết `visible`; β3-b sẽ nối
// hasPermission ở caller.
//
// Consumer thin (§K6-β3-a F2): `src/lib/offers/mask.ts` và `src/lib/cockpit/mask.ts`
// mỗi cái 1 wrapper 1-dòng gọi hàm này. CẤM chép logic loop.

export function maskFields<T extends Record<string, unknown>>(
  row: T,
  fields: readonly string[],
  visible: boolean,
): T {
  if (visible) return row;
  const out = { ...row } as Record<string, unknown>;
  for (const k of fields) {
    if (k in out) out[k] = null;
  }
  return out as T;
}
