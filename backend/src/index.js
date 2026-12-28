import express from "express";
import app from "./app.js";
import { connectDatabase } from "./config/database.js";

// Vercel invokes this application for each request. Warm instances reuse
// the database connection managed by connectDatabase.
const entry = express();
entry.use(async (_req, res, next) => {
  try {
    const connected = await connectDatabase();
    if (!connected) return res.status(503).json({ error: "Database unavailable" });
    next();
  } catch {
    res.status(503).json({ error: "Database unavailable" });
  }
});
entry.use(app);
export default entry;
