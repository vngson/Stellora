# Stellora

Ứng dụng chia sẻ vị trí riêng tư cho gia đình, gồm Android Kotlin/Compose, web Next.js và Supabase. Giao diện dùng hệ thiết kế Faedra/Perlora (Lexend local, bộ màu sáng/tối, control và table/dialog patterns), giữ logo Stellora và luồng bản đồ. [HTML gốc](docs/reference/stellora-full-flow-v2.html) được lưu làm tham chiếu ban đầu. Ứng dụng thật không dùng dữ liệu mẫu.

## Chạy web

Yêu cầu Node.js >= 20.9.

```sh
npm ci
cp apps/web/.env.example apps/web/.env.local
npm run dev
```

Điền `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (publishable hoặc anon key), và `SUPABASE_SERVICE_ROLE_KEY` trong `.env.local`. Service-role key chỉ được dùng trong Next.js Route Handler có `server-only`; không đưa vào biến `NEXT_PUBLIC_*`, Android, Git hoặc chat.

## Cấu hình Supabase

1. Tạo project hoặc dùng project riêng cho Stellora. Trong Authentication → Settings, **tắt Allow new users to sign up**. Tắt anonymous sign-ins, social providers và public signup qua email. `supabase/config.toml` cấu hình tương ứng khi chạy local.
2. Chạy toàn bộ `supabase/migrations/202612180001_stellora.sql` trong SQL Editor của project mới (hoặc `supabase db push` nếu đã liên kết bằng CLI). Migration tạo schema, RLS, RPC, trigger và Realtime. Chạy tiếp `supabase/migrations/202612180002_session_security.sql`; file này cũng dùng cập nhật project đã chạy bản đầu trước khi hoàn tất session hardening. Không chạy lặp lại migration đã áp dụng.
3. Authentication → Users → Add user: tạo admin đầu tiên, email confirmed. Sau đó chạy SQL bên dưới, thay email bằng tài khoản vừa tạo. Không có public bootstrap endpoint.
4. Đăng nhập web và đổi mật khẩu tạm thời. Các tài khoản sau tạo tại **Quản lý tài khoản**. Người dùng không tự đăng ký; admin hỗ trợ reset mật khẩu, không cần SMTP ở MVP.
5. Database → Extensions: bật **pg_cron**, rồi chạy `supabase/retention.sql` để xóa dữ liệu quá 90 ngày mỗi ngày. RLS vẫn ẩn điểm hết hạn ngay cả khi job chưa chạy. Theo dõi job tại `cron.job_run_details`.
6. Database → Replication/Publications: xác nhận `latest_locations` và `devices` nằm trong `supabase_realtime` (migration đã thêm). Không bật public read cho bất kỳ bảng nào.
7. Auth → URL Configuration: đặt Site URL theo URL Vercel sau khi deploy. Chỉ dùng HTTPS ở production.

```sql
update public.profiles set role = 'admin'
where email = 'YOUR_ADMIN_EMAIL';
```

Kiểm tra signup bị tắt: gọi `POST /auth/v1/signup` bằng publishable key với email thử nghiệm và xác nhận bị từ chối, đồng thời không tạo user. Không dùng tài khoản thật để thử. Bước này cần cấu hình dự án thực tế nên không nằm trong test PostgreSQL cục bộ.

## Android

Yêu cầu JDK 17 hoặc 21, Android SDK platform 35, build-tools 35, thiết bị Android 8+ có Google Play Services.

```sh
cp apps/android/local.properties.example apps/android/local.properties
cd apps/android
./gradlew :app:assembleDebug :app:testDebugUnitTest
```

Điền `sdk.dir`, `SUPABASE_URL`, `SUPABASE_KEY` vào `local.properties`. Chỉ dùng publishable/anon key. Không điền service role. APK: `apps/android/app/build/outputs/apk/debug/app-debug.apk`. Cài bằng Android Studio hoặc `adb install -r ...`.

Đăng nhập, đổi mật khẩu tạm thời, đặt tên thiết bị rồi chủ động đồng ý thu thập và bấm Bắt đầu chia sẻ. Cho phép **vị trí chính xác** và notification. Thiết bị đăng ký ở lần bật đầu tiên. Web: tạo nhóm → mời email đã được cấp → thành viên chấp nhận → tại Cài đặt chọn chia sẻ vị trí/lịch sử cho từng nhóm. Thu thập trên Android và chia sẻ cho gia đình là hai quyền riêng.

Mặc định lấy GPS mỗi 5 phút, lọc di chuyển 10m, ưu tiên độ chính xác cao; điều chỉnh trước khi bật service. Chỉ lưu điểm có sai số <=100m, heartbeat mỗi 30 phút. Room lưu trước khi gửi, upload tối đa 250 điểm/lô, UUID chống trùng, chỉ xóa hàng đợi sau xác nhận. WorkManager retry theo mạng với exponential backoff; không dùng periodic worker để hứa cập nhật mỗi 5 phút. Token mã hóa AES-GCM bằng Android Keystore; backup tắt. Dữ liệu offline thuộc app sandbox và bị xóa khi dừng/đăng xuất; nếu dừng khi mất mạng, yêu cầu tắt phía server được gửi khi có mạng trở lại. Điểm quá 90 ngày bị loại khỏi hàng đợi theo chính sách retention.

Không tự khởi động sau reboot, Force Stop hoặc khi hệ điều hành đã giết tiến trình. Người dùng mở lại app và bật chia sẻ. OEM/Battery Saver có thể trì hoãn; kiểm tra trên điện thoại thật. Phải có mạng khi bắt đầu chia sẻ hoặc đăng xuất để xác nhận quyền phía server. Thiết bị đã thu hồi có thể đăng ký mới sau đăng xuất/đăng nhập. Cần kiểm thử pin/chạy nền ít nhất 24 giờ trên các hãng mục tiêu.

Build release: Android Studio → Generate Signed Bundle/APK, chọn release và keystore riêng. Không commit keystore/password. R8 và resource shrinking đã bật. Debug APK không thay cho signed release.

## Deploy Vercel

Import repository, đặt **Root Directory = apps/web**, framework Next.js, cài ba biến môi trường tương ứng `.env.example`. Build command `npm run build`, install từ npm workspaces/lockfile. Deploy dùng Vercel Hobby theo điều khoản cá nhân và hạn mức. Không cần backend/VPS riêng. Không tự động deploy từ workspace này.

## Kiểm thử

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

Browser UI test (fixture riêng, không dùng tài khoản thật): `cd apps/web && npx playwright install chromium && npx playwright test`. Cấu hình test dùng `.next-test` riêng; có thể đặt `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` để dùng Chromium đã có. Ảnh kiểm tra nằm trong `docs/screenshots/`.

`npm test` dùng PostgreSQL WebAssembly (PGlite) để áp dụng toàn bộ migration với auth schema tối thiểu và kiểm tra RLS/consent/blocked JWT/admin guards/duplicate upload; không thay thế GoTrue/Realtime integration trên Supabase thật. `apps/web/tests/validation.test.ts` kiểm tra input và admin guards.

Checklist thiết bị thật và integration: [docs/TESTING.md](docs/TESTING.md). Tiến độ và giới hạn thực tế: [PROGRESS.md](PROGRESS.md).

## Quyền riêng tư và vận hành

- Global admin quản lý tài khoản, không có quyền đọc vị trí vượt RLS. Family owner chỉ quản lý nhóm.
- Khóa tài khoản: dừng chia sẻ, xóa refresh sessions, RLS/server kiểm tra trạng thái/phiên để chặn JWT cũ. Android nhận trạng thái khi có mạng (kiểm tra khoảng một phút), dừng GPS; web làm mới quyền và xóa dữ liệu khỏi bộ nhớ mỗi 15 giây. Mở khóa không tự bật chia sẻ.
- Cấp/reset mật khẩu yêu cầu người dùng đổi ở lần tiếp theo. Không ghi mật khẩu/token/tọa độ vào log quản trị.
- Xóa tài khoản phải xác nhận email, không tự xóa/khóa chính mình, bảo vệ admin cuối cùng. Chủ nhóm phải chuyển quyền hoặc xóa nhóm trước.
- Latest point tách khỏi history để chia sẻ vị trí hiện tại không làm lộ toàn bộ hành trình.
- Bản đồ nền tải từ OpenFreeMap; chỉ đường mở Google Maps với tọa độ khi người dùng bấm. Không có Google Maps API trả phí, geofence hoặc chỉ đường nội bộ.
- Chi phí mục tiêu 0đ trong hạn mức Supabase/Vercel; theo dõi database/bandwidth/realtime. Không cam kết miễn phí vô hạn.

## Thiết kế và kiểm tra UI

Style hiện tại: [DESIGN.md](DESIGN.md). Báo cáo rà UI theo Impeccable và bằng chứng trước/sau: [docs/UI_AUDIT.md](docs/UI_AUDIT.md). Favicon và home-screen icons được tạo từ logo gốc; tái tạo bằng `node scripts/generate-brand-assets.mjs`. Font Lexend local được tái sử dụng từ Faedra/Perlora kèm OFL license trong `apps/web/public/fonts/`.
