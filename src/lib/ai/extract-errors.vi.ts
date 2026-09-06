// K-ADS-SCANNER-UX-EXTRACT · L5 — Vietnamese i18n map for Extract All errors.
// Used by ExtractAllModal + ExtractStatusBanner to render human-readable copy.
// X-11 keeps AI brand ("Gemini") out of user copy → "AI Vision" placeholder in strings.

export type ExtractErrorCode =
  | 'AI_KEY_UNAVAILABLE'
  | 'AI_KEY_UNAVAILABLE_STAFF'
  | 'AI_KEY_UNAVAILABLE_LEADER'
  | 'RATE_LIMIT'
  | 'UNEXTRACTABLE'
  | 'TIMEOUT'
  | 'ABORT'
  | 'EXTRACT_ALREADY_RUNNING'
  | 'STAFF_NOT_ASSIGNED'
  | 'FORBIDDEN'
  | 'MODEL_UNKNOWN'
  | 'COUNT_TOO_LARGE'
  | 'UNKNOWN';

export const EXTRACT_ERRORS_VI: Readonly<Record<ExtractErrorCode, string>> = Object.freeze({
  AI_KEY_UNAVAILABLE: 'Chưa có key AI Vision — liên hệ Leader.',
  AI_KEY_UNAVAILABLE_STAFF: 'Bạn chưa có key AI Vision. Yêu cầu Leader/Founder cấp key hoặc cài key cá nhân.',
  AI_KEY_UNAVAILABLE_LEADER: 'Bạn chưa có key AI Vision. Cài key cá nhân ở /settings/ai-keys.',
  RATE_LIMIT: 'AI Vision quá tải, đang thử lại sau 30 giây…',
  UNEXTRACTABLE: 'Không đọc được domain từ ảnh này.',
  TIMEOUT: 'AI Vision phản hồi quá chậm, đã bỏ qua ảnh này.',
  ABORT: 'Đã dừng theo yêu cầu người dùng.',
  EXTRACT_ALREADY_RUNNING: 'Extract đang chạy trong workspace. Chờ hoàn tất hoặc yêu cầu dừng.',
  STAFF_NOT_ASSIGNED: 'Bạn chưa được giao advertiser này — liên hệ Leader.',
  FORBIDDEN: 'Bạn không có quyền extract các advertiser này.',
  MODEL_UNKNOWN: 'Model AI Vision không hợp lệ.',
  COUNT_TOO_LARGE: 'Vượt giới hạn 5000 creative mỗi lượt — chia nhỏ và thử lại.',
  UNKNOWN: 'Lỗi không xác định — vui lòng thử lại.',
});

export function translateExtractError(code: string | null | undefined, fallback = EXTRACT_ERRORS_VI.UNKNOWN): string {
  if (!code) return fallback;
  const entry = (EXTRACT_ERRORS_VI as Record<string, string | undefined>)[code];
  return entry ?? fallback;
}
