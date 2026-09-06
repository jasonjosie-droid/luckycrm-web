export type ExtractRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
export const EXTRACT_REQUEST_STATUSES: readonly ExtractRequestStatus[];
export function isExtractRequestStatus(v: unknown): v is ExtractRequestStatus;
