// K11 · role-rank sidecar — nguồn thuần cho thang vai, dùng chung server + client.
// Không import db/cookies/jose ⇒ bundle được vào client (nav-data.ts đọc trực tiếp).
// Luật 8e: KHÔNG có role-rank.ts cùng thư mục.

export const ROLES_LADDER = ['FOUNDER', 'LEADER', 'STAFF'];

// 3 bậc. KHÔNG còn tier vượt FOUNDER — SYSTEM đã gỡ (D458 · Block 2b · GUARD
// "no tier above FOUNDER"). Elevated mode là NĂNG LỰC gác bằng session.isElevated
// (requireElevated/checkElevatedApi), KHÔNG phải một rank trên FOUNDER.
export const ROLE_RANK = Object.freeze({
  FOUNDER: 5,
  LEADER: 3,
  STAFF: 1,
});

// V1b · HỎNG-ĐÓNG: tên vai không nhận diện ⇒ trả false, không phải "rank 0 lọt qua".
// Cửa gác ngày mai gõ nhầm `'MANAGER'` sẽ thành 403 nhìn thấy được, không phải lỗ mở âm thầm.
export function hasAtLeastRank(role, min) {
  const r = ROLE_RANK[role];
  const m = ROLE_RANK[min];
  if (typeof r !== 'number' || typeof m !== 'number') return false;
  return r >= m;
}
