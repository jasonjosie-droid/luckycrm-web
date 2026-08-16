// K7e · GỢI Ý TÊN DỰ ÁN (2026-08-17) — TypeScript sidecar cho suggest-offer-name.mjs.
// Nguồn thật là `.mjs` cùng thư mục (luật 8d). Không đặt trùng tên gốc với
// bất cứ `.ts`/`.tsx` cùng thư mục (luật 8e).

export const SUGGEST_SKIP_PREFIXES: readonly string[];

export function suggestOfferName(rawInput: unknown): string | null;

export function applyDomainBlur(state: {
  currentName: string;
  nameDirty: boolean;
  newDomain: unknown;
}): { domain: string; name: string };
