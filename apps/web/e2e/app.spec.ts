import { test, expect } from "@playwright/test";
const id = "00000000-0000-4000-8000-000000000001";
const user = {
  id,
  aud: "authenticated",
  role: "authenticated",
  email: "admin@example.test",
  app_metadata: { provider: "email" },
  user_metadata: { name: "Sơn" },
  created_at: new Date().toISOString(),
};
const profile = {
  ...user,
  name: "Sơn",
  role: "admin",
  status: "active",
  must_change_password: false,
};
const family = { id: "f1", name: "Gia đình mình", owner_id: id };
const device = {
  id: "d1",
  user_id: id,
  name: "Android · Sơn",
  sharing: true,
  revoked_at: null,
  last_seen_at: new Date().toISOString(),
  battery_level: 82,
};
const point = {
  id: "p1",
  device_id: "d1",
  latitude: 10.7769,
  longitude: 106.7009,
  accuracy: 14,
  battery_level: 82,
  recorded_at: new Date().toISOString(),
  address: "Quận 1, Thành phố Hồ Chí Minh",
};
test.setTimeout(90000);
test("login, map, family, privacy, admin and responsive style", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  let latestPoint = { ...point };
  let historyPoints = [point];
  let hideLocation = false;
  let failProfile = false;
  let styleRequests = 0;
  page.on("request", (request) => {
    if (request.url().includes("tiles.openfreemap.org/styles/"))
      styleRequests++;
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("http://127.0.0.1:54325/**", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    let body: unknown = [];
    if (url.pathname.endsWith("/token"))
      body = {
        access_token:
          "eyJhbGciOiJIUzI1NiJ9." +
          Buffer.from(
            JSON.stringify({
              sub: id,
              exp: Math.floor(Date.now() / 1000) + 3600,
              role: "authenticated",
              session_id: id,
            }),
          ).toString("base64url") +
          ".test",
        refresh_token: "test-refresh",
        expires_in: 3600,
        token_type: "bearer",
        user,
      };
    else if (url.pathname.endsWith("/user")) body = user;
    else if (url.pathname.endsWith("/profiles")) {
      if (failProfile && url.searchParams.has("id")) {
        await route.fulfill({
          status: 503,
          json: { message: "temporary network failure" },
        });
        return;
      }
      body = url.searchParams.has("id") ? profile : [profile];
    } else if (url.pathname.endsWith("/families")) body = [family];
    else if (url.pathname.endsWith("/family_members"))
      body = [
        {
          family_id: "f1",
          user_id: id,
          share_location: true,
          share_history: true,
        },
      ];
    else if (url.pathname.endsWith("/devices")) body = [device];
    else if (url.pathname.endsWith("/latest_locations"))
      body = hideLocation ? [] : [latestPoint];
    else if (url.pathname.endsWith("/location_history")) {
      await new Promise((resolve) => setTimeout(resolve, 200));
      body = historyPoints;
    } else if (url.pathname.includes("/rpc/")) body = "f1";
    await route.fulfill({ status: 200, json: body });
  });
  let adminCalls = 0;
  await page.route("**/api/admin/**", async (route) => {
    if (route.request().url().includes("audit-logs")) {
      await route.fulfill({ json: [] });
      return;
    }
    adminCalls++;
    if (adminCalls === 1) {
      await new Promise((resolve) => setTimeout(resolve, 800));
      await route.fulfill({
        status: 503,
        json: { error: "Không kết nối được Supabase." },
      });
    } else {
      await route.fulfill({
        json: [
          { ...profile, device_count: 1 },
          {
            ...profile,
            id: "other-user",
            name: "Thành viên SQL",
            email: "member@example.test",
            role: "user",
            device_count: 0,
          },
        ],
      });
    }
  });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Chào mừng trở lại" }),
  ).toBeVisible();
  await page.screenshot({
    path: "../../docs/screenshots/login-desktop.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByLabel("Mật khẩu", { exact: true }).fill("test-password-123");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Gia đình mình", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Quận 1, Thành phố Hồ Chí Minh", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".maplibregl-canvas")).toBeVisible({
    timeout: 30000,
  });
  await expect(page.locator(".real-marker").first()).toBeVisible({
    timeout: 30000,
  });
  expect(
    await page
      .locator(".map-host")
      .evaluate((el) => el.getBoundingClientRect().height),
  ).toBeGreaterThan(250);
  const liveCanvas = await page.locator(".maplibregl-canvas").elementHandle();
  const liveMarker = await page.locator(".real-marker").first().elementHandle();
  const styleCount = styleRequests;
  // Pan/zoom is user-owned; a heartbeat must not snap the camera back.
  const canvasBox = await page.locator(".maplibregl-canvas").boundingBox();
  await page.mouse.move(
    canvasBox!.x + canvasBox!.width * 0.3,
    canvasBox!.y + canvasBox!.height * 0.4,
  );
  await page.mouse.down();
  await page.mouse.move(
    canvasBox!.x + canvasBox!.width * 0.3 + 100,
    canvasBox!.y + canvasBox!.height * 0.4 + 50,
    { steps: 10 },
  );
  await page.mouse.up();
  await expect(async () => {
    const before = await liveMarker!.getAttribute("style");
    await page.waitForTimeout(150);
    expect(await liveMarker!.getAttribute("style")).toBe(before);
  }).toPass({ timeout: 5000 });
  const pannedStyle = await liveMarker!.getAttribute("style");
  latestPoint = { ...latestPoint, battery_level: 80 };
  await page.getByRole("button", { name: "Làm mới", exact: true }).click();
  await expect(page.locator(".metrics")).toContainText("80%");
  expect(await liveMarker!.getAttribute("style")).toBe(pannedStyle);

  latestPoint = {
    ...latestPoint,
    latitude: latestPoint.latitude + 0.001,
    battery_level: 79,
  };
  await page.getByRole("button", { name: "Làm mới", exact: true }).click();
  await expect(page.locator(".metrics")).toContainText("79%");
  expect(await liveCanvas!.evaluate((el) => el.isConnected)).toBe(true);
  expect(await liveMarker!.evaluate((el) => el.isConnected)).toBe(true);
  await expect
    .poll(() => liveMarker!.getAttribute("style"))
    .not.toBe(pannedStyle);
  expect(styleRequests).toBe(styleCount);
  // The actual 15-second polling path also updates in place.
  latestPoint = { ...latestPoint, battery_level: 78 };
  await expect(page.locator(".metrics")).toContainText("78%", {
    timeout: 20000,
  });
  expect(await liveMarker!.evaluate((el) => el.isConnected)).toBe(true);
  expect(await liveCanvas!.evaluate((el) => el.isConnected)).toBe(true);
  expect(styleRequests).toBe(styleCount);
  // An unavailable permission check clears sensitive points but keeps the base map.
  failProfile = true;
  await page.getByRole("button", { name: "Làm mới", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Thử lại", exact: true }),
  ).toBeVisible({ timeout: 20000 });
  await expect(page.locator(".real-marker")).toHaveCount(0);
  expect(await liveCanvas!.evaluate((el) => el.isConnected)).toBe(true);
  failProfile = false;
  await page.getByRole("button", { name: "Thử lại", exact: true }).click();
  await expect(page.locator(".metrics")).toContainText("78%");
  expect(await liveCanvas!.evaluate((el) => el.isConnected)).toBe(true);
  hideLocation = true;
  await page.getByRole("button", { name: "Làm mới", exact: true }).click();
  await expect(page.locator(".real-marker")).toHaveCount(0);
  expect(await liveCanvas!.evaluate((el) => el.isConnected)).toBe(true);
  hideLocation = false;
  await page.getByRole("button", { name: "Làm mới", exact: true }).click();
  await expect(page.locator(".real-marker")).toHaveCount(1);

  await page.screenshot({
    path: "../../docs/screenshots/map-desktop.png",
    fullPage: true,
    animations: "disabled",
  });
  await page
    .getByRole("button", { name: "Lịch sử", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Điểm đã ghi nhận" }),
  ).toBeVisible();
  const historyCanvas = await page
    .locator(".maplibregl-canvas")
    .elementHandle();
  await expect(page.locator(".real-marker")).toHaveCount(1);
  const historyMarker = await page.locator(".real-marker").elementHandle();
  const historyStyleCount = styleRequests;
  const deviceDropdown = page.getByRole("combobox", {
    name: "Thiết bị",
    exact: true,
  });
  await deviceDropdown.click();
  await expect(
    page.getByRole("option", { name: "Sơn · Android · Sơn", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await page.screenshot({
    path: "../../docs/screenshots/history-dropdown.png",
    animations: "disabled",
  });
  await page.keyboard.press("Escape");
  await expect(deviceDropdown).toBeFocused();
  historyPoints = [
    point,
    { ...point, id: "p2", latitude: point.latitude + 0.002 },
    { ...point, id: "p3", latitude: point.latitude + 0.003 },
  ];
  // A real polling refresh must add history without unmounting the map.
  await expect(page.locator(".event")).toHaveCount(3, { timeout: 20000 });
  expect(await historyCanvas!.evaluate((el) => el.isConnected)).toBe(true);
  expect(await historyMarker!.evaluate((el) => el.isConnected)).toBe(true);
  expect(styleRequests).toBe(historyStyleCount);
  historyPoints = [];
  await page.getByLabel("Ngày", { exact: true }).fill("2026-01-01");
  await expect(page.locator(".event")).toHaveCount(0);
  await expect(page.locator(".real-marker")).toHaveCount(0);
  await page.getByRole("button", { name: "Gia đình", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Gia đình", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cài đặt", exact: true }).click();
  await expect(
    page.getByRole("switch", { name: "Chia sẻ lịch sử" }),
  ).toBeChecked();
  await page
    .getByRole("button", { name: "Quản lý tài khoản", exact: true })
    .click();
  await expect(
    page.getByText("Đang tải tài khoản từ Supabase…", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Không tìm thấy tài khoản.", { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("alert").filter({ hasText: "Không kết nối được Supabase." }),
  ).toBeVisible();
  await expect(
    page.getByText("Không tìm thấy tài khoản.", { exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Làm mới danh sách", exact: true })
    .click();
  await expect(page.getByText(user.email, { exact: true })).toBeVisible();
  await expect(
    page.getByText("member@example.test", { exact: true }),
  ).toBeVisible();
  expect(adminCalls).toBe(2);
  await page
    .getByRole("button", { name: "Thêm tài khoản", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  const roleDropdown = page.getByRole("dialog").getByRole("combobox", {
    name: "Vai trò",
    exact: true,
  });
  await roleDropdown.click();
  await expect(
    page.getByRole("option", { name: "Quản trị viên", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "../../docs/screenshots/account-dropdown.png",
    animations: "disabled",
  });
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(roleDropdown).toHaveText("Quản trị viên");
  expect(
    await page
      .locator("dialog form")
      .evaluate((form) => new FormData(form as HTMLFormElement).get("role")),
  ).toBe("admin");
  await page
    .getByRole("dialog")
    .getByRole("combobox", { name: "Trạng thái", exact: true })
    .click();
  await page.getByRole("option", { name: "Đã khóa", exact: true }).click();
  expect(
    await page
      .locator("dialog form")
      .evaluate((form) => new FormData(form as HTMLFormElement).get("status")),
  ).toBe("blocked");
  await roleDropdown.click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await page.getByRole("button", { name: "Đóng", exact: true }).click();
  await page
    .getByRole("button", { name: "Đổi giao diện", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Sửa", exact: true }).first(),
  ).toHaveCSS("background-color", "rgb(48, 35, 31)");
  await page.screenshot({
    path: "../../docs/screenshots/admin-dark.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.getByRole("button", { name: "Bản đồ", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".real-marker").first()).toBeVisible({
    timeout: 30000,
  });
  await page.screenshot({
    path: "../../docs/screenshots/map-mobile-dark.png",
    fullPage: true,
    animations: "disabled",
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});
