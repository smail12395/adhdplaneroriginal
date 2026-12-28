import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { authenticate } from "./authMiddleware.js";
import { User } from "../models/User.js";
import { env } from "../config/env.js";

test("Bearer middleware loads only an active authenticated user", async () => {
  const originalFindById = User.findById;
  const originalSecret = env.jwtAccessSecret;
  env.jwtAccessSecret = "test-access-secret";
  const token = jwt.sign(
    { sub: "507f1f77bcf86cd799439011" },
    env.jwtAccessSecret,
    { expiresIn: "15m" }
  );
  User.findById = async () => ({
    _id: "507f1f77bcf86cd799439011",
    isActive: true,
    toJSON() {
      return { _id: this._id, isActive: true };
    }
  });

  try {
    let nextCalled = false;
    const req = { headers: { authorization: `Bearer ${token}` } };
    await authenticate(
      req,
      {},
      (error) => {
        assert.equal(error, undefined);
        nextCalled = true;
      }
    );
    assert.equal(nextCalled, true);
    assert.equal(req.user._id, "507f1f77bcf86cd799439011");
  } finally {
    User.findById = originalFindById;
    env.jwtAccessSecret = originalSecret;
  }
});

test("Bearer middleware rejects missing tokens", async () => {
  let received;
  await authenticate(
    { headers: {} },
    {},
    (error) => {
      received = error;
    }
  );
  assert.equal(received.statusCode, 401);
});
