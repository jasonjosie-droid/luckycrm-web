// K-ADS-SCANNER-UX-EXTRACT · D358 · H12 sidecar — ExtractJob lifecycle status.
// Runtime state cho workspace singleton Extract job (in-memory Map).
// Luật 8e: KHÔNG có extract-status.ts cùng thư mục.

export const EXTRACT_STATUSES = Object.freeze(['PENDING', 'RUNNING', 'DONE', 'CANCELLED']);

export function isExtractStatus(v) {
  return typeof v === 'string' && EXTRACT_STATUSES.includes(v);
}
