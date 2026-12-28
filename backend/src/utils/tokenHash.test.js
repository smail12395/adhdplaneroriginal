import test from "node:test";
import assert from "node:assert/strict";
import { hashRefreshToken } from "./tokenHash.js";

test("hashRefreshToken is deterministic and secret-dependent", () => {
  const token = "refresh-token";
  const first = hashRefreshToken(token, "secret-one");
  const second = hashRefreshToken(token, "secret-one");

  assert.equal(first, second);
  assert.notEqual(first, hashRefreshToken(token, "secret-two"));
});
