import dotenv from "dotenv";

dotenv.config();

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: Number(process.env.PORT ?? 4000),
  mongoUri: process.env.MONGODB_URI ?? "",
  mongodbDnsServers: process.env.MONGODB_DNS_SERVERS ?? "1.1.1.1,8.8.8.8",
  clientOrigin: process.env.CLIENT_ORIGIN ?? "http://localhost:5173",
  frontendUrl: process.env.FRONTEND_URL ?? "http://localhost:5173",
  jwtAccessSecret:
    process.env.JWT_ACCESS_SECRET ?? process.env.JWT_SECRET ?? "",
  jwtRefreshSecret:
    process.env.JWT_REFRESH_SECRET ?? process.env.JWT_SECRET ?? "",
  accessTokenExpiresIn: process.env.ACCESS_TOKEN_EXPIRES_IN ?? "15m",
  refreshTokenExpiresIn: process.env.REFRESH_TOKEN_EXPIRES_IN ?? "7d",
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
  googleRedirectUri: process.env.GOOGLE_REDIRECT_URI ?? ""
};

export const isProduction = env.nodeEnv === "production";
export const isDev = env.nodeEnv === "development";

/**
 * Validate JWT configuration. Production requires separate, explicitly set
 * access and refresh secrets; the legacy JWT_SECRET fallback is accepted only
 * in development.
 */
export function validateAuthConfig() {
  const problems = [];
  if (!env.jwtAccessSecret) {
    problems.push("JWT_ACCESS_SECRET is not set");
  }
  if (!env.jwtRefreshSecret) {
    problems.push("JWT_REFRESH_SECRET is not set");
  }
  if (env.nodeEnv === "production") {
    if (env.jwtAccessSecret === env.jwtRefreshSecret) {
      problems.push("JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must not be identical");
    }
    if (process.env.JWT_SECRET && (!process.env.JWT_ACCESS_SECRET || !process.env.JWT_REFRESH_SECRET)) {
      problems.push("legacy JWT_SECRET fallback is insufficient; set JWT_ACCESS_SECRET and JWT_REFRESH_SECRET");
    }
  }
  if (problems.length === 0) return;
  const message = `Auth configuration: ${problems.join("; ")}`;
  if (env.nodeEnv === "production") {
    throw new Error(message);
  }
  console.warn(message);
}
