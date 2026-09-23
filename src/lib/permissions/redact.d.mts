// K6-β2a · V1 · TYPES cho `redact.mjs` — hàm thuần cắt ma trận PC v2 tại nguồn.
//
// D62 · D75 · D44 · D175. Sidecar `.d.mts` cho `.mjs` thuần (luật 8d/8e):
// giữ TS type mà không kéo Prisma/auth vào bundle client.
//
// Kiểu `string` (không `PermissionKey`) ở entry point — vì hàm thuần này
// nhận dữ liệu chuỗi từ DB (chuỗi permKey), tự lọc registry bên trong. Đưa
// union hẹp vào signature = ép caller phải cast tại call-site (khó chịu vô ích).

/** Bậc vai 3 mức (K11 · role-rank.mjs). SYSTEM là trạng thái, không phải bậc. */
export type MemberRole = 'STAFF' | 'LEADER' | 'FOUNDER';

/** Thông tin caller — tất cả từ SERVER (KHÔNG caller-supplied). */
export type CallerInfo = {
  /** Bậc vai của caller trong workspace hiện tại. */
  role: MemberRole;
  /** Trạng thái SYSTEM nâng quyền tạm (D68). Vượt mọi bậc, thấy mọi dòng/ô. */
  isElevated: boolean;
  /** Quyền hiệu dụng caller có (default-by-role ∪ explicit grants · β1). */
  granted: readonly string[];
};

/** Dòng member đầu vào — DB shape (userId + role + grants explicit). */
export type MemberIn = {
  userId: number;
  name?: string;
  email?: string;
  /** Chuỗi role thô từ Membership.role — coerce về MemberRole bên trong. */
  role: string;
  /** Grants explicit từ bảng Permission (KHÔNG bao gồm default-by-role). */
  grants: ReadonlyArray<{ permKey: string; grantedBy?: number | null }>;
};

/** Trạng thái một ô ma trận (chỉ tồn tại khi member ĐÃ có hàng Permission). */
export type CellState = {
  /**
   * §HF-GRANT-MODEL · V6 (D183·D184): source suy từ `grantedBy` của hàng
   * `Permission`. `null` ⇒ `'default'` (seed theo vai, được 4 điểm gắn seed
   * ghi lúc tạo/đổi vai); có giá trị ⇒ `'grant'` (cấp tay · D44 label).
   */
  source: 'grant' | 'default';
  /** Ai cấp — `null` khi seed theo vai; số khi cấp tay (D44). */
  grantedBy: number | null;
};

/** Dòng member đã lọc — cells CHỈ chứa entry cho ô visible + đã có. */
export type MemberOut = {
  userId: number;
  name?: string;
  email?: string;
  role: string;
  /** Ô caller thấy được (D62). Khoá vắng mặt ⇒ ô trống ở UI (chưa tick). */
  cells: Record<string, CellState>;
};

/** Đầu vào redact — tất cả đã lấy sẵn ở SERVER, hàm thuần không I/O. */
export type RedactInput = {
  caller: CallerInfo;
  members: readonly MemberIn[];
  /** Tập khoá registry K6-α (nguồn duy nhất — filter grants ngoài registry). */
  permKeys: readonly string[];
  // §HF-GRANT-MODEL · V6 (D183·D184): BỎ `roleDefaults`. Sau khi bỏ merge
  // default-by-role ở `server.ts` (V1) và 4 điểm gắn seed ghi Permission
  // (V4 · `grantedBy=null` cho seed), source suy từ `grantedBy` của hàng
  // Permission — không cần tra `ROLE_DEFAULT_GRANTS` ở lớp redact nữa.
};

/** Đầu ra redact — permKeys chỉ còn ô visible (D62), members đã Lọc DÒNG (D75). */
export type RedactOutput = {
  /** Chỉ ô caller có thẩm quyền (D62 ẨN ô ngoài thẩm quyền). */
  permKeys: readonly string[];
  /** Đã lọc: dòng bậc cao hơn caller KHÔNG có (D75 · không phải hidden flag). */
  members: readonly MemberOut[];
};

/**
 * Cắt ma trận PC v2 tại nguồn — HÀM THUẦN 0 I/O.
 *
 * 3 luật quyết định (D175(b) khai thành DỮ LIỆU):
 * - Lọc DÒNG (D75): caller không SYSTEM ⇒ bỏ member có bậc CAO HƠN. Bằng
 *   bậc hoặc thấp hơn: giữ. Bậc member lạ: bỏ (fail-safe).
 * - Lọc Ô (D62): permKey ∉ caller.granted (và không SYSTEM) ⇒ không xuất
 *   hiện ở output.permKeys VÀ không có cells[permKey] ở bất kỳ dòng nào.
 *   Đây là "ẨN LUÔN", không "khoá + tooltip".
 * - Cấp được (D44): implicit — permKey xuất hiện trong output ⇒ caller cấp
 *   được (vì visible = caller đã có).
 *
 * Grants ngoài registry: bị loại (registry là nguồn duy nhất của tập khoá).
 * Input rỗng / caller 0 quyền: trả rỗng, KHÔNG throw, KHÔNG "thấy tất cả".
 */
export function redact(input: RedactInput): RedactOutput;
