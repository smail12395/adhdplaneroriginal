import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { authService } from "./authService.js";
import { RefreshToken } from "../models/RefreshToken.js";
import { User } from "../models/User.js";
import { env } from "../config/env.js";
import { hashRefreshToken } from "../utils/tokenHash.js";

test("refresh rotation rejects reused tokens and creates a new session", async () => {
  const originalCreate = RefreshToken.create;
  const originalFindById = User.findById;
  const originalFindOneAndUpdate = RefreshToken.findOneAndUpdate;
  const originalUpdateMany = RefreshToken.updateMany;
  const originalAccessSecret = env.jwtAccessSecret;
  const originalRefreshSecret = env.jwtRefreshSecret;
  env.jwtAccessSecret = "test-access-secret";
  env.jwtRefreshSecret = "test-refresh-secret";

  const userId = "507f1f77bcf86cd799439011";
  const refreshToken = jwt.sign(
    { sub: userId },
    env.jwtRefreshSecret,
    { expiresIn: "7d" }
  );
  const record = {
    userId,
    tokenHash: hashRefreshToken(refreshToken, env.jwtRefreshSecret),
    expiresAt: new Date(Date.now() + 60_000),
    revokedAt: null
  };
  const user = {
    _id: { toString: () => userId },
    email: "test@example.com",
    isActive: true,
    async save() {},
    toJSON() {
      return { _id: userId, email: this.email };
    }
  };

  let rotations = 0;
  RefreshToken.findOneAndUpdate = async () => {
    rotations += 1;
    if (rotations === 1) {
      record.revokedAt = new Date();
      return record;
    }
    return null;
  };
  RefreshToken.create = async () => ({});
  RefreshToken.updateMany = async () => ({});
  User.findById = async () => user;

  try {
    const result = await authService.rotateRefreshToken(refreshToken);
    assert.ok(result.accessToken);
    assert.ok(result.refreshToken);
    assert.notEqual(result.refreshToken, refreshToken);
    assert.ok(record.revokedAt);
    await assert.rejects(
      authService.rotateRefreshToken(refreshToken),
      /Invalid refresh token/
    );
  } finally {
    RefreshToken.findOneAndUpdate = originalFindOneAndUpdate;
    RefreshToken.create = originalCreate;
    RefreshToken.updateMany = originalUpdateMany;
    User.findById = originalFindById;
    env.jwtAccessSecret = originalAccessSecret;
    env.jwtRefreshSecret = originalRefreshSecret;
  }
});
