import { test, expect } from "@playwright/test";
import { createServer, type Server } from "node:http";
const uid = "00000000-0000-4000-8000-000000000001";
const users = Array.from({ length: 4 }, (_, i) => ({
  id: i ? `00000000-0000-4000-8000-00000000000${i + 1}` : uid,
  email: `member${i}@example.test`,
  last_sign_in_at: null,
}));
const profile = {
  id: uid,
  name: "Admin",
  email: users[0].email,
  role: "admin",
  status: "active",
  must_change_password: false,
};
const token =
  "eyJhbGciOiJIUzI1NiJ9." +
  Buffer.from(
    JSON.stringify({
      sub: uid,
      session_id: uid,
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
  ).toString("base64url") +
  ".fixture";
let backend: Server;
test.beforeAll(async () => {
  backend = createServer((req, res) => {
    const url = new URL(req.url!, "http://localhost");
    let body: unknown;
    if (url.pathname === "/auth/v1/user")
      body = {
        ...users[0],
        aud: "authenticated",
        app_metadata: {},
        user_metadata: {},
      };
    else if (url.pathname === "/auth/v1/admin/users")
      body = { users, aud: "authenticated" };
    else if (url.pathname === "/rest/v1/rpc/live_session") body = true;
    else if (url.pathname === "/rest/v1/rpc/admin_rate_limit") body = true;
    else if (url.pathname === "/rest/v1/profiles")
      body = url.searchParams.get("id")?.startsWith("eq.")
        ? profile
        : users.map((u, i) => ({
            ...profile,
            ...u,
            name: i ? "Member " + i : "Admin",
            role: i ? "user" : "admin",
          }));
    else if (url.pathname === "/rest/v1/admin_audit_logs")
      body = [
        {
          id: 1,
          actor_id: uid,
          target_user_id: users[1].id,
          action: "account_created",
        },
      ];
    else if (url.pathname === "/rest/v1/devices") body = [{ user_id: uid }];
    else {
      res.writeHead(404);
      res.end("{}");
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  });
  await new Promise<void>((resolve, reject) => {
    backend.once("error", reject);
    backend.listen(54325, "127.0.0.1", resolve);
  });
});
test.afterAll(async () => {
  await new Promise<void>((resolve, reject) =>
    backend.close((e) => (e ? reject(e) : resolve())),
  );
});
test("real Next.js admin handler retrieves Auth users, profiles and device counts", async ({
  request,
}) => {
  const unauthorized = await request.get("/api/admin/accounts");
  expect(unauthorized.status()).toBe(401);
  const response = await request.get("/api/admin/accounts", {
    headers: { Authorization: "Bearer " + token },
  });
  expect(response.status(), await response.text()).toBe(200);
  const accounts = await response.json();
  expect(accounts).toHaveLength(4);
  expect(accounts[0]).toMatchObject({
    id: uid,
    role: "admin",
    device_count: 1,
  });
  expect(accounts[1]).toMatchObject({ role: "user", device_count: 0 });
  expect(response.headers()["cache-control"]).toBe("no-store");
});

test("admin audit resolves account names instead of exposing raw identifiers", async ({
  request,
}) => {
  const response = await request.get("/api/admin/audit-logs", {
    headers: { Authorization: "Bearer " + token },
  });
  expect(response.status()).toBe(200);
  const logs = await response.json();
  expect(logs[0]).toMatchObject({
    actor_name: "Admin",
    target_name: "Member 1",
    target_email: "member1@example.test",
  });
});
