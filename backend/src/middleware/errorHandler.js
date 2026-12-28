export function notFoundHandler(req, res) {
  res.status(404).json({
    error: `Route not found: ${req.method} ${req.path}`,
    code: "ROUTE_NOT_FOUND",
    requestId: req.requestId
  });
}

export function errorHandler(error, req, res, _next) {
  const requestId = req.requestId;
  if (error.name === "ZodError") {
    const details = error.issues.map(({ path, message }) => ({
      path: path.join("."),
      message
    }));
    if (process.env.NODE_ENV === "development") {
      console.error(JSON.stringify({
        timestamp: new Date().toISOString(),
        requestId,
        method: req.method,
        route: req.originalUrl.split("?")[0],
        errorName: error.name,
        details
      }));
    }
    return res.status(400).json({
      error: "Validation failed",
      code: "VALIDATION_ERROR",
      details,
      requestId
    });
  }

  const statusCode =
    Number.isInteger(error.statusCode) && error.statusCode >= 400
      ? error.statusCode
      : 500;

  if (statusCode >= 500) {
    console.error(JSON.stringify({
      timestamp: new Date().toISOString(),
      requestId,
      method: req.method,
      route: req.originalUrl.split("?")[0],
      errorName: error.name,
      message: error.message,
      stack: process.env.NODE_ENV === "development" ? error.stack : undefined
    }));
  }

  res.status(statusCode).json({
    error: statusCode >= 500 ? "Internal server error" : error.message,
    code: error.code || (statusCode >= 500 ? "INTERNAL_ERROR" : "REQUEST_ERROR"),
    requestId,
    ...(process.env.NODE_ENV === "development" && statusCode >= 500
      ? { message: error.message }
      : {})
  });
}
