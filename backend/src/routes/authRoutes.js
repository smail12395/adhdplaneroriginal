import { Router } from "express";
import { authController } from "../controllers/authController.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { authRateLimit } from "../middleware/rateLimitMiddleware.js";
import { requireCsrf } from "../middleware/csrfMiddleware.js";

const router = Router();

router.post("/register", authRateLimit, asyncHandler(authController.register));
router.post("/login", authRateLimit, asyncHandler(authController.login));
router.post("/refresh", requireCsrf, asyncHandler(authController.refresh));
router.post("/logout", requireCsrf, asyncHandler(authController.logout));
router.post("/logout-all", authMiddleware.authenticate, requireCsrf, asyncHandler(authController.logoutAll));
router.get("/me", authMiddleware.authenticate, asyncHandler(authController.me));
router.get("/google/config", asyncHandler(authController.googleConfig));
router.get("/google/start", asyncHandler(authController.googleStart));
router.get("/google/callback", asyncHandler(authController.googleCallback));
router.post("/google/desktop-start", asyncHandler(authController.googleDesktopStart));
router.get("/google/desktop-callback", asyncHandler(authController.googleDesktopCallback));
router.post("/google/desktop-token", asyncHandler(authController.googleDesktopToken));
router.post("/google", asyncHandler(authController.google));

export default router;