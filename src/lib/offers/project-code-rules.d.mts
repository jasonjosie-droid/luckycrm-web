// K7d · TẠO DỰ ÁN (2026-08-17) — TypeScript sidecar cho project-code-rules.mjs.
// Nguồn thật là `.mjs` cùng thư mục (luật 8d). Đặt tên KHÁC `project-code.ts`
// để không vi phạm luật 8e (collision `.mjs`+`.d.mts`+`.ts` cùng tên gốc).

export function familyOf(code: string): string;

export type ProjectCodeValidation =
  | { ok: true }
  | { ok: false; reason: 'format' }
  | { ok: false; reason: 'duplicate' | 'family_hijack'; conflict: string };

export function validateProjectCode(
  rawCode: unknown,
  ctx: { existingCodes?: readonly string[] }
): ProjectCodeValidation;

export function suggestNextProjectCode(
  rawSource: unknown,
  ctx: { existingCodes?: readonly string[] }
): string;
