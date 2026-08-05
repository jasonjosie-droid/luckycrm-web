// PANDORA · nodeId validator.
// DATA_CONTRACT §2 bất biến: kebab-case, có dấu chấm phân cấp (VD "accounts.close-book").
// Không đụng cards đang tồn tại — nó chỉ chặn nhập rác.

const RE = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9]+(?:-[a-z0-9]+)*)*$/;

export function isValidNodeId(id: unknown): id is string {
  if (typeof id !== 'string') return false;
  if (id.length < 1 || id.length > 128) return false;
  return RE.test(id);
}
