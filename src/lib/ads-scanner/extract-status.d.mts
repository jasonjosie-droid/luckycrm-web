export type ExtractStatus = 'PENDING' | 'RUNNING' | 'DONE' | 'CANCELLED';
export const EXTRACT_STATUSES: readonly ExtractStatus[];
export function isExtractStatus(v: unknown): v is ExtractStatus;
