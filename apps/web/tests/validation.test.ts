import { test } from "node:test";
import assert from "node:assert/strict";
import { accountSchema, protectAccount } from "../lib/validation";
test("account input and administrative invariants", () => {
  assert.equal(
    accountSchema.safeParse({ name: "A", email: "bad", role: "admin" }).success,
    false,
  );
  assert.equal(
    accountSchema.safeParse({
      name: "A",
      email: "a@example.com",
      role: "admin",
      password: "short",
    }).success,
    false,
  );
  assert.throws(() =>
    protectAccount(
      "a",
      { id: "a", role: "admin", status: "active" },
      "block",
      2,
    ),
  );
  assert.throws(() =>
    protectAccount(
      "a",
      { id: "b", role: "admin", status: "active" },
      "update",
      1,
      "user",
    ),
  );
  assert.doesNotThrow(() =>
    protectAccount(
      "a",
      { id: "b", role: "user", status: "active" },
      "block",
      1,
    ),
  );
});
