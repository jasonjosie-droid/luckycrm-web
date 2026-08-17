// K13 · V9 (D122c · RULE-3) — luật mật khẩu tối thiểu khai MỘT chỗ.
// /signup và /invite/[code]/accept-with-password đều đọc từ đây, CẤM khai lại con số.

export const PASSWORD_MIN_LENGTH = 8;

export function isPasswordAcceptable(pwd) {
  return typeof pwd === 'string' && pwd.length >= PASSWORD_MIN_LENGTH;
}
