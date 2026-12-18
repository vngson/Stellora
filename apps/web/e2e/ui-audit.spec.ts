import { test, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
const id = "00000000-0000-4000-8000-000000000001";
const user = {
  id,
  aud: "authenticated",
  role: "authenticated",
  email: "admin@example.test",
  app_metadata: { provider: "email" },
  user_metadata: { name: "Sơn" },
  created_at: "2026-12-18T00:00:00Z",
};
const profile = {
  ...user,
  name: "Sơn",
  role: "admin",
  status: "active",
  must_change_password: false,
};
const accounts = [
  { ...profile, device_count: 0 },
  ...Array.from({ length: 10 }, (_, i) => ({
    ...profile,
    id: `user-${i}`,
    email: `thanhvien${i}@example.test`,
    name:
      i === 0
        ? "Thành viên có tên dài để kiểm tra giao diện"
        : "Thành viên " + (i + 1),
    role: "user",
    status: i === 1 ? "blocked" : "active",
    device_count: i % 3,
  })),
];
test.setTimeout(120000);
test("audit all web screens at desktop, tablet and mobile sizes", async ({
  page,
}) => {
  const root =
    "../../docs/screenshots/" + (process.env.STELLORA_AUDIT_PHASE || "after");
  await mkdir(root, { recursive: true });
  let withFamily = false,
    locationShared = false;
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("http://127.0.0.1:54325/**", async (route) => {
    const url = new URL(route.request().url());
    let data: unknown = [];
    if (url.pathname.endsWith("/token"))
      data = {
        access_token:
          "eyJhbGciOiJIUzI1NiJ9." +
          Buffer.from(
            JSON.stringify({
              sub: id,
              session_id: id,
              exp: Math.floor(Date.now() / 1000) + 3600,
            }),
          ).toString("base64url") +
          ".fixture",
        refresh_token: "fixture",
        expires_in: 3600,
        token_type: "bearer",
        user,
      };
    else if (url.pathname.endsWith("/profiles"))
      data = url.searchParams.has("id") ? profile : [profile];
    else if (url.pathname.endsWith("/user")) data = user;
    else if (url.pathname.endsWith("/families"))
      data = withFamily
        ? [
            { id: "family1", name: "Gia đình Sơn", owner_id: id },
            { id: "family2", name: "Gia đình khác", owner_id: id },
          ]
        : [];
    else if (url.pathname.endsWith("/family_members"))
      data = withFamily
        ? [
            {
              family_id: "family1",
              user_id: id,
              share_location: locationShared,
              share_history: false,
            },
            {
              family_id: "family2",
              user_id: id,
              share_location: false,
              share_history: false,
            },
          ]
        : [];
    else if (url.pathname.includes("/rpc/")) {
      const body = route.request().postDataJSON();
      if (body?.operation === "sharing") locationShared = body.location;
      data = "family1";
    }
    await route.fulfill({ json: data });
  });
  await page.route("**/api/admin/**", (route) =>
    route.fulfill({
      json: route.request().url().includes("audit-logs")
        ? [
            {
              id: 1,
              actor_id: id,
              target_user_id: "user-0",
              actor_name: "Sơn",
              target_name: "Thành viên",
              target_email: "member@example.test",
              action: "account_created",
              created_at: "2026-12-18T02:15:00Z",
            },
          ]
        : accounts,
    }),
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  if (process.env.STELLORA_AUDIT_PHASE !== "before") {
    await expect(
      page.locator('link[rel=icon][href*="favicon.ico"]'),
    ).toHaveCount(1);
    const favicon = await page.request.get("/favicon.ico");
    expect(favicon.ok()).toBe(true);
    expect((await favicon.body()).length).toBeGreaterThan(100);
    expect(
      await page
        .locator("body")
        .evaluate((el) => getComputedStyle(el).fontFamily),
    ).toContain("Lexend");
  }
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByLabel("Mật khẩu", { exact: true }).fill("fixture-password");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Bản đồ gia đình", exact: true }),
  ).toBeVisible();
  const sizes = [
    { name: "desktop", width: 1440, height: 1000 },
    { name: "tablet", width: 900, height: 1000 },
    { name: "mobile", width: 390, height: 844 },
  ];
  const screens = [
    "Quản lý tài khoản",
    "Gia đình",
    "Thiết bị",
    "Thông báo",
    "Cài đặt",
    "Nhật ký quản trị",
    "Lịch sử",
    "Bản đồ",
  ];
  const checks = [];
  for (const size of sizes) {
    await page.setViewportSize(size);
    for (let i = 0; i < screens.length; i++) {
      await page
        .getByRole("navigation", { name: "Điều hướng" })
        .getByRole("button", { name: screens[i], exact: true })
        .click();
      if (i === 0)
        await expect(
          page.getByText("admin@example.test", { exact: true }),
        ).toBeVisible();
      await page.screenshot({
        path: `${root}/${size.name}-${i}.png`,
        fullPage: true,
        animations: "disabled",
      });
      checks.push({
        size: size.name,
        screen: screens[i],
        ...(await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth > innerWidth,
          unnamedButtons: [...document.querySelectorAll("button")].filter(
            (el) =>
              el.getClientRects().length &&
              !el.getAttribute("aria-label") &&
              !el.getAttribute("title") &&
              !el.textContent?.trim(),
          ).length,
        }))),
      });
    }
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page
    .getByRole("button", { name: "Quản lý tài khoản", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Thêm tài khoản", exact: true })
    .click();
  if (process.env.STELLORA_AUDIT_PHASE !== "before") {
    await expect(
      page.getByRole("dialog", { name: "Thêm tài khoản", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Tạo tài khoản", exact: true }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("dialog")
        .getByLabel("Mật khẩu tạm thời (ít nhất 12 ký tự)", { exact: true }),
    ).toHaveAttribute("type", "password");
  }
  await page.screenshot({
    path: `${root}/account-dialog.png`,
    fullPage: true,
    animations: "disabled",
  });
  await page.keyboard.press("Escape");
  if (process.env.STELLORA_AUDIT_PHASE !== "before") {
    await page
      .getByRole("button", { name: "Xóa", exact: true })
      .first()
      .click();
    await expect(
      page.getByRole("dialog", { name: "Xóa tài khoản", exact: true }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("dialog")
        .getByRole("button", { name: "Xóa tài khoản", exact: true }),
    ).toHaveClass(/destructive/);
    await page.screenshot({
      path: `${root}/delete-dialog.png`,
      fullPage: true,
      animations: "disabled",
    });
    await page.keyboard.press("Escape");
    await page.locator(".skip-link").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#main-content")).toBeFocused();
  }
  await page
    .getByRole("button", { name: "Đổi giao diện", exact: true })
    .click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  const darkColors = await page
    .locator(".pill.good")
    .first()
    .evaluate((el) => ({
      color: getComputedStyle(el).color,
      background: getComputedStyle(el).backgroundColor,
    }));
  await writeFile(`${root}/dark-colors.json`, JSON.stringify(darkColors));
  await page.screenshot({
    path: `${root}/admin-dark.png`,
    fullPage: true,
    animations: "disabled",
  });
  if (process.env.STELLORA_AUDIT_PHASE !== "before") {
    await page.setViewportSize({ width: 390, height: 844 });
    await page
      .getByRole("button", { name: "Quản lý tài khoản", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Sửa", exact: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Nhóm 100 tiếp", exact: true }),
    ).toBeHidden();
    await page.getByRole("button", { name: "Sau", exact: true }).click();
    await expect(page.getByText("Trang 2/2", { exact: false })).toBeVisible();
    await page
      .getByLabel("Tìm tài khoản", { exact: true })
      .fill("không-tồn-tại");
    await expect(
      page.getByRole("button", { name: "Xóa bộ lọc", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Xóa bộ lọc", exact: true }).click();
    await expect(
      page.getByText("admin@example.test", { exact: true }),
    ).toBeVisible();
    withFamily = true;
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Gia đình Sơn", exact: true }),
    ).toBeVisible();
    const familySelector = page.getByLabel("Chọn gia đình trên thiết bị nhỏ", {
      exact: true,
    });
    await expect(familySelector).toBeVisible();
    await page
      .getByRole("button", { name: "Đổi giao diện", exact: true })
      .click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await familySelector.click();
    await expect(page.locator(".dropdown-popup[data-open]")).toHaveCSS(
      "background-color",
      "rgb(57, 40, 34)",
    );
    const menuBox = await page
      .locator(".dropdown-popup[data-open]")
      .boundingBox();
    expect(menuBox!.x).toBeGreaterThanOrEqual(0);
    expect(menuBox!.x + menuBox!.width).toBeLessThanOrEqual(390);
    await page.screenshot({
      path: `${root}/mobile-dropdown-dark.png`,
      fullPage: true,
      animations: "disabled",
    });
    await page
      .getByRole("option", { name: "Gia đình khác", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Gia đình khác", exact: true }),
    ).toBeVisible();
    await familySelector.click();
    await page
      .getByRole("option", { name: "Gia đình Sơn", exact: true })
      .click();
    await page.getByRole("button", { name: "Cài đặt", exact: true }).click();
    await expect(
      page.getByRole("switch", { name: "Chia sẻ lịch sử", exact: true }),
    ).toBeDisabled();
    await page
      .getByRole("switch", { name: "Chia sẻ vị trí", exact: true })
      .click();
    await expect(
      page.getByRole("switch", { name: "Chia sẻ lịch sử", exact: true }),
    ).toBeEnabled();
    await page.screenshot({
      path: `${root}/privacy-mobile-dark.png`,
      fullPage: true,
      animations: "disabled",
    });
  }
  await writeFile(
    `${root}/checks.json`,
    JSON.stringify({ checks, errors }, null, 2),
  );
  expect(errors).toEqual([]);
  expect(checks.every((c) => !c.overflow && c.unnamedButtons === 0)).toBe(true);
});
