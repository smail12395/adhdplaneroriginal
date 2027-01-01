import { Router } from "express";
import mongoose from "mongoose";

const router = Router();

router.get("/", (_req, res) => {
  res.json({
    status: "ok",
    service: "adhd-planner-api",
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    build: "18aa9b7",
    timestamp: new Date().toISOString()
  });
});

export default router;
