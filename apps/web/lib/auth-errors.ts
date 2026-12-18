export function loginError(error: { code?: string; status?: number }): string {
  if (error.code === "email_not_confirmed")
    return "Email chưa được xác nhận. Liên hệ quản trị viên để xác nhận tài khoản được cấp.";
  if (error.code === "over_request_rate_limit" || error.status === 429)
    return "Bạn thử đăng nhập quá nhiều lần. Vui lòng đợi một lát rồi thử lại.";
  if (error.code === "user_banned")
    return "Tài khoản đã bị khóa. Liên hệ quản trị viên.";
  if (error.code === "invalid_credentials")
    return "Email hoặc mật khẩu không đúng.";
  return "Không đăng nhập được. Kiểm tra kết nối và thử lại.";
}
