// K-ADS-SCANNER-UX-EXTRACT · D361 · sidecar — AiKeyRequest.status whitelist.
// STAFF request grant lifecycle: PENDING → APPROVED | REJECTED | CANCELLED.
// Partial unique index guards (requester, provider) khỏi dup PENDING.
// Luật 8e: KHÔNG có extract-request-status.ts cùng thư mục.

export const EXTRACT_REQUEST_STATUSES = Object.freeze(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']);

export function isExtractRequestStatus(v) {
  return typeof v === 'string' && EXTRACT_REQUEST_STATUSES.includes(v);
}
