# Kiểm thử trước khi sử dụng dữ liệu thật

## Supabase integration

- Public signup bị từ chối ở Auth API, không tạo account mới.
- Bootstrap admin, tạo user, user đổi mật khẩu đầu tiên; đổi metadata không bỏ qua được yêu cầu đổi mật khẩu.
- Admin tạo/sửa/khóa/mở khóa/reset/xóa account; user gọi admin API nhận 403; không có service-role key trong browser bundle.
- Hai user ở hai nhóm khác nhau không thấy dữ liệu nhau. Cùng nhóm nhưng chưa đồng ý chia sẻ không thấy GPS. Share location không tự mở history. Admin ngoài nhóm không thấy GPS.
- Token đã thu hồi không đọc được dữ liệu sau khi tài khoản được mở lại. Reset password chặn phiên cũ kể cả sau khi user hoàn tất đổi mật khẩu.
- Hai request đồng thời không thể xóa/hạ quyền/khóa mọi admin. Chủ nhóm phải chuyển quyền trước khi xóa account.
- Device revoke chặn upload/heartbeat. Stop không xóa history server; Clear history xóa latest lẫn history. Retry batch không nhân đôi điểm.
- Realtime chỉ gửi dữ liệu mà RLS cho phép; thu hồi quyền làm mới dữ liệu web. Xác nhận pg_cron xóa các điểm quá 90 ngày.

## Android thật

- Login/logout/refresh token/persistence; không mất queue khi request thất bại.
- Quyền chính xác/tương đối, từ chối quyền, thu hồi quyền khi chạy; tắt/bật GPS; notification Start/Stop.
- Màn hình tắt, chuyển app, đứng yên, di chuyển, Battery Saver, mạng mất rồi có lại, queue nhiều hơn 250 điểm, độ chính xác kém.
- Dừng khi offline không tiếp tục ghi GPS. Sau có mạng, đồng bộ cờ tắt; không upload queue đã hủy. Đăng xuất không để user mới dùng queue hay device cũ.
- Admin block/revoke khi service chạy: dừng sau lần kiểm tra có mạng; unlock không tự chạy lại.
- Force Stop/reboot không tự chạy lại. Đo pin 24 giờ trên thiết bị thật; không suy ra mức pin từ emulator.
- Build và cài APK release đã ký, kiểm tra R8; Google Play Services là điều kiện của Fused Location Provider.

## Web trực quan

- So sánh với Faedra/Perlora: giữ logo Stellora, Lexend local, màu ivory/oxblood/vermilion sáng/tối, serif page heading, neutral sidebar, table/dialog/input patterns; giữ map/member/detail flow.
- Desktop 1440px, tablet 900px, mobile 390px; light/dark; bàn phím và nhãn input; loading/empty/error states.
- Lịch sử phân trang, đổi ngày/thiết bị, không hiển thị history nếu quyền bị tắt.

## Kết quả trên workspace (18/12/2026)

Web lint/typecheck/production build PASS; PostgreSQL authorization + validation suites PASS; Playwright desktop/mobile PASS; Android debug build/unit test/lint PASS. Supabase migrations đã áp dụng, bảng/RPC xác minh chỉ đọc, signup bị từ chối với `signup_disabled`. Chưa bootstrap admin, xác minh cron hoặc kiểm thử điện thoại thật.
