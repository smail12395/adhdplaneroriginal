import crypto from "node:crypto";

function sanitizeRequestId(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return /^[A-Za-z0-9._-]{1,80}$/.test(trimmed) ? trimmed : null;
}

export function requestContext(req, res, next) {
  req.requestId =
    sanitizeRequestId(req.get("x-request-id")) ||
    crypto.randomUUID();
  res.setHeader("X-Request-ID", req.requestId);
  req.startedAt = Date.now();

  res.on("finish", () => {
    const context = {
      timestamp: new Date().toISOString(),
      requestId: req.requestId,
      method: req.method,
      route: req.originalUrl.split("?")[0],
      status: res.statusCode,
      durationMs: Date.now() - req.startedAt
    };
    if (req.user?._id) context.userId = req.user._id.toString();
    console.log(JSON.stringify(context));
  });

  next();
}
