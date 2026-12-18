# Quyết định

- HTML gốc là nguồn visual authority; tái sử dụng nguyên CSS và logo, chuyển hành vi sang React/Supabase.
- Closed registration; tài khoản do web admin cấp. Supabase dashboard chỉ bootstrap lần đầu.
- Supabase là backend duy nhất; Next.js Route Handlers dùng Admin API phía server.
- Quyền admin từ bảng profiles được bảo vệ, không lấy từ user_metadata.
- Auth session tồn tại được kiểm tra ở RLS và Admin API để JWT cũ không vượt trạng thái thu hồi.
- Latest point riêng với history; chia sẻ theo từng nhóm và cần đồng ý riêng cho lịch sử.
- 90 ngày cố định; cron hàng ngày, RLS ẩn dữ liệu quá hạn ngay.
- MapLibre/OpenFreeMap; Google Maps URL khi bấm chỉ đường; không geofence/routing server.
- Android minSdk26, target35; lấy GPS Foreground Service theo lựa chọn người dùng, WorkManager chỉ retry. Không autostart sau reboot/Force Stop.
- PostgreSQL WebAssembly chỉ phục vụ kiểm thử RLS cục bộ; môi trường thật cần kiểm tra GoTrue/Realtime và Android hardware riêng.
