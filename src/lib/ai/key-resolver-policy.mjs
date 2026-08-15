// K11 · policy sidecar cho key-resolver — 2 hàm THUẦN, không I/O, test hành vi
// chạy trên hàng thật (§0.2 luật 8d). Luật 8e: tên gốc khác mọi .ts cùng
// thư mục (key-resolver-policy.mjs ≠ key-resolver.ts).
//
// Bất biến cách ly (memory project_lkcrm_ai_key_governance_v1):
//   SYSTEM có personal key nhưng KHÔNG cấp xuống.
// ⇒ Hai hàm cạnh nhau khác nhau ĐÚNG một vai (SYSTEM). Không được rút gọn
// về cùng một biểu thức — sẽ san phẳng chính sách có chủ đích.

import { hasAtLeastRank } from '../role-rank.mjs';

export function canOwnAiKey(role) {
  return hasAtLeastRank(role, 'LEADER'); // SYSTEM (rank 9) tự lọt.
}

export function canGrantAiKey(role) {
  // 🟥 SYSTEM cố ý bị loại tường minh — bất biến cách ly. Đột biến bỏ vế
  // này ⇒ guard hành vi phải ĐỎ.
  return role !== 'SYSTEM' && hasAtLeastRank(role, 'LEADER');
}
