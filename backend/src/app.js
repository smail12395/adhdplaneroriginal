import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import { env } from "./config/env.js";
import healthRoutes from "./routes/healthRoutes.js";
import taskRoutes from "./routes/taskRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import plannerRoutes from "./routes/plannerRoutes.js";
import inboxRoutes from "./routes/inboxRoutes.js";
import timeBlockRoutes from "./routes/timeBlockRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import focusRoutes from "./routes/focusRoutes.js";
import syncRoutes from "./routes/syncRoutes.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { requestContext } from "./middleware/requestContextMiddleware.js";

const app = express();

app.use(requestContext);
app.use(helmet());
app.use(
  cors({
    origin: env.clientOrigin.split(",").map((value) => value.trim()),
    credentials: true
  })
);
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());
if (env.nodeEnv !== "test") app.use(morgan("tiny"));

app.get("/", (_req, res) => res.json({
  service: "adhd-planner-api",
  version: "v1",
  health: "/api/v1/health"
}));
app.get(["/favicon.ico", "/favicon.png"], (_req, res) => res.status(204).end());

app.use("/api/v1/health", healthRoutes);
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/users", userRoutes);
app.use("/api/v1/notifications", notificationRoutes);
app.use("/api/v1/planner", plannerRoutes);
app.use("/api/v1/inbox", inboxRoutes);
app.use("/api/v1/focus-sessions", focusRoutes);
app.use("/api/v1/time-blocks", timeBlockRoutes);
app.use("/api/v1/tasks", taskRoutes);
app.use("/api/v1/sync", syncRoutes);
app.use("/api/v1/dashboard", dashboardRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
