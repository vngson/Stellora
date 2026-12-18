import { test } from "node:test";
import assert from "node:assert/strict";
import { loginError } from "../lib/auth-errors";
test("login errors distinguish confirmation from invalid credentials and network failures", () => {
  assert.match(loginError({ code: "email_not_confirmed" }), /Email chưa được xác nhận/);
  assert.equal(loginError({ code: "invalid_credentials" }), "Email hoặc mật khẩu không đúng.");
  assert.match(loginError({ status: 429 }), /quá nhiều lần/);
  assert.match(loginError({ code: "user_banned" }), /bị khóa/);
  assert.match(loginError({}), /Kiểm tra kết nối/);
});
