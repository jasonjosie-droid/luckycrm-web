// IA/N1a (2026-08-12) — pure helper. Nút "Suggest code" của N1b gọi, KHÔNG
// tự ghi vào DB. `projectCode` là SET-ONCE (PLAN-IA §4.5) — người dùng chấp
// nhận suggestion hoặc gõ lại rồi POST/PATCH.

/**
 * Gợi ý `projectCode` từ landingDomain (đã normalize qua domain-normalize.mjs).
 *
 * Quy tắc:
 *   - Bỏ TLD (`.com`, `.io`, `.ai`, …), giữ base
 *   - Base có dấu `-`/`_` ⇒ ghép chữ cái đầu mỗi từ (BC · MMO · …)
 *   - Không có dấu ⇒ 2 chữ cái đầu của base (SC · EV · AR · …)
 *   - Uppercase, cắt tối đa 8 ký tự (khớp `projectCode VARCHAR(8)` schema:1189)
 *   - Input rỗng/không phải chuỗi ⇒ trả '' (client không auto-fill)
 *
 * Ví dụ:
 *   scispace.com       → 'SC'
 *   everbee.io         → 'EV'
 *   big-commerce.com   → 'BC'
 *   arcads.ai          → 'AR'
 *   foo_bar_baz.io     → 'FBB'
 */
export function suggestProjectCode(domain: unknown): string {
  if (typeof domain !== 'string') return '';
  const trimmed = domain.trim().toLowerCase();
  if (!trimmed) return '';
  const base = trimmed.split('.')[0];
  if (!base) return '';
  const words = base.split(/[-_]+/).filter(Boolean);
  const code = words.length >= 2
    ? words.map((w) => w[0]).join('')
    : base.slice(0, 2);
  return code.toUpperCase().slice(0, 8);
}
