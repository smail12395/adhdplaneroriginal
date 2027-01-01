import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { OAuth2Client } from "google-auth-library";

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET = "test-access-secret";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret";
process.env.GOOGLE_CLIENT_ID = "test-client-id";
process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
process.env.GOOGLE_REDIRECT_URI = "http://localhost:4000/api/v1/auth/google/callback";

const { authService, getGoogleOAuthClient } = await import("./authService.js");
const { env } = await import("../config/env.js");
const { User } = await import("../models/User.js");
const { RefreshToken } = await import("../models/RefreshToken.js");

function fakeUser(data) {
  const doc = {
    ...data,
    _id: new mongoose.Types.ObjectId(),
    lastLoginAt: null,
    async save() {
      return this;
    },
    toJSON() {
      const { save, toJSON, ...rest } = this;
      return rest;
    }
  };
  return doc;
}

test("Google token client uses the desktop redirect URI when supplied", () => {
  const desktopUri = "https://adhdplaneroriginal-h9b2.vercel.app/api/v1/auth/google/desktop-callback";
  const client = getGoogleOAuthClient(desktopUri);
  assert.equal(client.redirectUri, desktopUri);
});

test("Google token client defaults to the web redirect URI", () => {
  const client = getGoogleOAuthClient();
  assert.equal(client.redirectUri, env.googleRedirectUri);
});

test("exchangeGoogleCode sends the PKCE verifier to Google", async (t) => {
  const desktopUri = "https://adhdplaneroriginal-h9b2.vercel.app/api/v1/auth/google/desktop-callback";
  const client = new OAuth2Client("test-client-id", "test-client-secret", desktopUri);
  const requests = [];
  t.mock.method(client.transporter, "request", async (options) => {
    requests.push(options);
    return { data: { id_token: "fake-id-token" } };
  });
  t.mock.method(authService, "verifyGoogleIdToken", async () => ({
    sub: "google-verifier-test",
    email: "verifier-test@example.com",
    email_verified: true
  }));

  const profile = await authService.exchangeGoogleCode("auth-code", "verifier-value", {
    createSession: false,
    redirectUri: desktopUri,
    client
  });

  assert.equal(profile.email, "verifier-test@example.com");
  assert.equal(requests.length, 1);
  const body = new URLSearchParams(requests[0].data);
  assert.equal(body.get("code"), "auth-code");
  assert.equal(body.get("code_verifier"), "verifier-value");
  assert.equal(body.get("grant_type"), "authorization_code");
  assert.equal(body.get("redirect_uri"), desktopUri);
});

test("web Google login creates a new user and issues tokens", async (t) => {
  const created = [];
  t.mock.method(User, "findOne", async () => null);
  t.mock.method(User, "create", async (data) => {
    const user = fakeUser(data);
    created.push(user);
    return user;
  });
  t.mock.method(RefreshToken, "create", async () => ({}));

  const result = await authService.findOrCreateGoogleUser({
    sub: "google-web-new",
    email: "web-new@example.com",
    name: "Web New",
    email_verified: true,
    picture: null
  });

  assert.ok(result.accessToken, "new Google user should receive an access token");
  assert.ok(result.refreshToken, "new Google user should receive a refresh token");
  assert.equal(result.user.email, "web-new@example.com");
  assert.deepEqual(result.user.authProviders, ["google"]);
  assert.equal(created.length, 1);
  assert.equal(created[0].googleId, "google-web-new");
});

test("web Google login links an existing local account and issues tokens", async (t) => {
  const existing = fakeUser({
    email: "existing@example.com",
    name: "Existing",
    authProviders: ["local"],
    googleId: null,
    passwordHash: "x"
  });
  t.mock.method(User, "findOne", async (query) => (query.googleId ? null : existing));
  t.mock.method(User, "create", async () => {
    throw new Error("should not create a duplicate user");
  });
  t.mock.method(RefreshToken, "create", async () => ({}));

  const result = await authService.findOrCreateGoogleUser({
    sub: "google-web-link",
    email: "existing@example.com",
    name: "Existing",
    email_verified: true,
    picture: null
  });

  assert.ok(result.accessToken, "linked Google user should receive an access token");
  assert.ok(result.refreshToken, "linked Google user should receive a refresh token");
  assert.equal(existing.googleId, "google-web-link");
  assert.deepEqual(existing.authProviders, ["local", "google"]);
});