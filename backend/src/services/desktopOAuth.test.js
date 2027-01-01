import test from "node:test";
import assert from "node:assert/strict";

const { resolveGoogleDesktopRedirectUri } = await import("./desktopOAuth.js");

test("desktop redirect uses the requesting API host in production", () => {
  assert.equal(
    resolveGoogleDesktopRedirectUri({
      requestHost: "adhdplaneroriginal-h9b2.vercel.app",
      nodeEnv: "production"
    }),
    "https://adhdplaneroriginal-h9b2.vercel.app/api/v1/auth/google/desktop-callback"
  );
});

test("desktop redirect uses http for local development requests", () => {
  assert.equal(
    resolveGoogleDesktopRedirectUri({
      requestHost: "127.0.0.1:4000",
      nodeEnv: "test"
    }),
    "http://127.0.0.1:4000/api/v1/auth/google/desktop-callback"
  );
});

test("explicit desktop redirect override wins", () => {
  assert.equal(
    resolveGoogleDesktopRedirectUri({
      requestHost: "example.com",
      nodeEnv: "production",
      override: "https://legacy.example.com/desktop-callback"
    }),
    "https://legacy.example.com/desktop-callback"
  );
});

test("derives the desktop callback from the web callback when no host is available", () => {
  assert.equal(
    resolveGoogleDesktopRedirectUri({
      nodeEnv: "production",
      webRedirectUri: "https://app.example.com/api/v1/auth/google/callback"
    }),
    "https://app.example.com/api/v1/auth/google/desktop-callback"
  );
});