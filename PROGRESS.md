# Stellora — tiến độ

## Đã hoàn thành

- Đọc HTML người dùng cung cấp; lưu nguyên bản tại docs/reference/stellora-full-flow-v2.html, tách logo và tái sử dụng CSS gốc.
- Web Next.js: đăng nhập/đăng xuất/khôi phục phiên/đổi mật khẩu, bản đồ MapLibre/OpenFreeMap, vị trí mới nhất, lịch sử theo ngày/phân trang, nhóm/lời mời, quyền chia sẻ riêng cho vị trí và lịch sử, thiết bị/thu hồi/xóa lịch sử, cảnh báo pin/cập nhật cũ, light/dark, responsive.
- Web admin: cấp/sửa/khóa/mở khóa/reset/xóa tài khoản, search/filter/pagination, audit log. Server xác thực phiên, role, account status, input, origin và rate limit. Không có service key trong browser/Android.
- Supabase migrations/RLS: tách latest/history, kiểm tra session tồn tại, chặn token cũ sau block/revocation, bảo vệ admin cuối cùng và family owner, UUID idempotency, retention 90 ngày.
- Android Kotlin/Compose: login/session Keystore/đổi mật khẩu, đăng ký thiết bị, consent rõ ràng, Foreground Service/thông báo Start–Stop, Fused Location Provider, Room offline queue, batch upload, heartbeat, WorkManager retry, trạng thái GPS/mạng/revoke và hủy queue khi dừng.
- Cấu hình key người dùng cung cấp đã chuyển khỏi file .example sang apps/web/.env.local và apps/android/local.properties được ignore; file mẫu trở lại placeholder. Source secret scan PASS. Android dùng publishable key; web secret chỉ phía server.
- Supabase live: xác minh GET limit=0 cho đủ 8 bảng (200), RPC live_session có; anonymous location access bị từ chối. Người dùng đã áp dụng migrations 001 + 002.
- Supabase Auth live: disable_signup=true; POST signup thử bằng email example.invalid trả 422 signup_disabled.

## Kiểm chứng đã chạy

- npm run lint: PASS.
- npm run typecheck: PASS.
- npm test: PASS (PostgreSQL/PGlite authorization suite và validation suite; gồm RLS giữa tài khoản, consent riêng, admin không override GPS, duplicate upload, stale JWT/account block, session revocation, bảo vệ admin cuối/family owner).
- npm run build: PASS, production Next.js với cấu hình thực.
- Playwright: PASS, đăng nhập → map → history → family → privacy → admin → dialog → dark → mobile, không có pageerror. Test dùng auth/data fixture tách riêng, bản đồ thật OpenFreeMap. Ảnh tại docs/screenshots/.
- Review trực quan: giữ logo/palette/type/layout gốc; đã sửa tương phản chữ phụ, nút dark và map controls. Người review xác nhận các lỗi được sửa.
- Android :app:assembleDebug, :app:testDebugUnitTest, :app:lintDebug: PASS. APK đã build với publishable key cấu hình, khoảng 10.6 MB. Lint còn warning về dependency mới hơn, kapt và SharedPreferences commit có chủ đích.

## Còn cần làm trước khi dùng thật

- Tạo admin đầu tiên trong Supabase Auth Dashboard và gán profiles.role='admin' theo README. Kiểm tra chỉ đọc cho thấy chưa có admin tại thời điểm bàn giao. Không tự tạo credential thay người dùng.
- Bật pg_cron và chạy supabase/retention.sql; chưa xác nhận job đã được cài. RLS đã ẩn điểm quá 90 ngày, nhưng xóa vật lý cần job.
- Kiểm thử đăng nhập và toàn bộ luồng bằng tài khoản thật sau bootstrap; test Playwright dùng fixture, không phải chứng nhận GoTrue/Realtime end-to-end.
- Cài APK vào Android có Google Play Services; đo pin, GPS, offline, lock screen/Battery Saver/Force Stop trên thiết bị thật. Chưa có thiết bị được kết nối để xác nhận.
- Ký APK release và deploy Vercel khi cần; chưa publish/deploy hay commit source tự động.

## Giới hạn đã công bố

- Không bảo đảm chu kỳ GPS tuyệt đối; không tự bật sau reboot/Force Stop. Service đang chạy kiểm tra quyền/account khi có mạng; offline không thể nhận ngay trạng thái khóa từ server.
- Dừng khi offline dừng thu thập ngay, xóa queue chưa gửi; việc tắt chia sẻ phía server được retry khi có mạng. Latest point trước đó có thể vẫn hiển thị tới khi server nhận lệnh tắt.
- Địa chỉ dùng Android Geocoder nếu khả dụng. Nền bản đồ/sprite phụ thuộc OpenFreeMap; có thể có cảnh báo thiếu một số icon POI từ style bên ngoài.
- Free tier chịu hạn mức và chính sách nhà cung cấp.

## Sửa luồng danh sách quản trị

- Kiểm tra Supabase thật xác nhận có 4 Auth users và 4 profiles tương ứng, admin active và không bắt đổi mật khẩu.
- Danh sách admin dùng token của phiên đang được React theo dõi, tránh đợi đọc lại session trước mỗi request. GET timeout 20 giây.
- Phân biệt loading/error/empty, lỗi hiển thị ngay tại trang và có nút làm mới. Tự refresh mỗi 60 giây và khi quay lại cửa sổ để nhận tài khoản tạo ngoài web/qua SQL. Áp dụng tương tự cho nhật ký.
- Thêm integration test qua Next.js Route Handler thật với Supabase HTTP fixture (không mock chính endpoint admin), xác nhận nhận đủ 4 tài khoản, số thiết bị và chặn request chưa đăng nhập.
- Thêm UI regression test request chậm → lỗi 503 → nút làm mới → danh sách hiển thị. Test dùng URL và server secret giả, không tác động Supabase thật.

## Favicon và UI theo Faedra (yêu cầu mới nhất)

- Đã thêm favicon ICO 16/32/48px, icon192 và apple180 từ logo gốc; Next.js routes kiểm tra thành công. Script tái tạo tại scripts/generate-brand-assets.mjs.
- Theo chỉ đạo mới của người dùng, style Faedra/Perlora thay thế style HTML ban đầu: Lexend local (3 subsets + OFL), tokens sáng/tối, neutral sidebar, controls/bảng/dialog/auth/empty-state patterns. Không sửa source Faedra.
- Rà toàn bộ 8 màn hình web ở desktop 1440, tablet 900 và mobile 390; ảnh trước/sau trong docs/screenshots/before và after. Đã chỉnh mobile account cards, family selector, filters/pagination, target sizes, password show/hide, dialog labels/destructive actions, empty states và audit-name/action display.
- Sửa history toggle không tự bật location consent, và map không reset camera sau mỗi polling; reduced motion được áp dụng.
- Impeccable engine 0.1.18 không khả dụng; đã đọc và áp dụng audit/polish/craft-floor trực tiếp, rà source và render. Báo cáo docs/UI_AUDIT.md ghi rõ phạm vi, bằng chứng và giới hạn.
- Kiểm chứng: production build PASS; lint/typecheck PASS; 3 unit/database suites PASS; 4 Playwright tests PASS (real Next admin API fixture, audit-name lookup, workflow/error/retry, all-screen audit). Audit bổ sung keyboard skip-link/Escape, named delete dialog, mobile pagination/search, group selector and consent dependency PASS.
- Review trực quan độc lập: ship cho phạm vi 7 ảnh reviewed, không còn material blocker. Chưa chứng nhận screen reader, touch phần cứng, Safari hay Android UI; Android UI nằm ngoài lượt sửa web này.
- DESIGN.md và .impeccable/design.json cập nhật theo các token đã ship; source Supabase thật không bị thay đổi trong lượt UI này.

## Giữ bản đồ ổn định khi cập nhật vị trí

- Marker được giữ theo thiết bị và chỉ đổi tọa độ khi vị trí thay đổi; không xóa/tạo lại toàn bộ marker mỗi lần polling/realtime. Đường lịch sử cập nhật bằng GeoJSONSource.setData thay vì tạo lại source/layer.
- Giữ camera khi dữ liệu mới đến hoặc tạm thời rỗng; chỉ fit lại khi đổi lựa chọn/ngày/thiết bị. Số marker theo thứ tự danh sách thiết bị.
- Khi kiểm tra hồ sơ gặp lỗi tạm thời, xóa dữ liệu nhạy cảm và cho phép thử lại nhưng giữ nền bản đồ đang mở. Kiểm tra quyền và thu hồi chia sẻ vẫn hoạt động.
- Regression xác nhận trước sửa marker bị thay mới. Sau sửa: giữ cùng canvas/marker, giữ camera sau pan, cập nhật tọa độ/pin, chu kỳ polling thật 15 giây, không request lại style, xóa điểm khi mất quyền/dữ liệu và phục hồi sau lỗi hồ sơ đều PASS với Supabase fixture.
- Kiểm chứng: production build, lint/typecheck và 3 unit/database suites PASS; toàn bộ 4 Playwright tests PASS. Chưa kiểm tra phiên điện thoại thật trong lượt này.

## Sửa tải lại bản đồ trang Lịch sử

- Tìm thấy nguyên nhân riêng ở component cha: effect phụ thuộc object thiết bị/điểm mới mỗi lần polling và xóa history trước khi truy vấn, khiến nhánh chứa Map bị unmount dù Map đã cập nhật tăng dần.
- Chỉ xóa lịch sử khi đổi trang, ID thiết bị hoặc ngày; polling cập nhật kết quả tại chỗ, vẫn xóa điểm khi truy vấn lỗi/không còn quyền. Dùng ID thiết bị ổn định thay cho object trong dependencies.
- Thêm regression qua polling 15 giây với phản hồi lịch sử chậm: thêm điểm phải giữ nguyên canvas/marker và không tải lại style; đổi ngày không giữ điểm cũ. Test trước sửa xác nhận canvas bị tháo ra.
- Sau sửa: workflow Playwright có regression Lịch sử PASS; lint và typecheck PASS. Kiểm thử dùng Supabase fixture, chưa xác nhận trên phiên người dùng thật.

## Dropdown Faedra và chuẩn bị commit đầu tiên

- Tái sử dụng cấu trúc Select của Faedra/Perlora trên @base-ui/react 1.6.0; chuyển Tailwind sang CSS tokens Stellora và dùng icon hiện có.
- Thay toàn bộ select native: gia đình desktop/mobile, thiết bị ở Lịch sử, bộ lọc vai trò/trạng thái, các trường trong form tài khoản. Ngày vẫn dùng date input.
- Menu trong native dialog portal vào dialog và dùng focus containment của dialog; hỗ trợ nhãn, dấu chọn, bàn phím, Escape và giá trị FormData.
- Workflow Playwright xác nhận mở/chọn menu, End/Enter, Escape không đóng nhầm form, FormData role/status đúng; ảnh desktop tại docs/screenshots/history-dropdown.png và account-dropdown.png. Không tạo/sửa tài khoản Supabase thật trong kiểm thử.
- Repo chưa có commit và remote chưa có nhánh; theo yêu cầu người dùng, commit đầu tiên gồm source hiện có và các bản sửa. File cấu hình key, node_modules và build output được gitignore; quét file chuẩn bị commit không thấy mẫu private key/secret/JWT thực.
- Kiểm chứng: lint/typecheck, 3 unit/database suites, 2 admin API tests, workflow dropdown và audit 8 màn hình ở desktop/tablet/mobile PASS. Đã xem ảnh menu desktop/dialog/mobile dark; mobile không tràn ngang. Chưa kiểm tra touch trên điện thoại thật.
