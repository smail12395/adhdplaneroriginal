import { Router } from "express";
import { userController } from "../controllers/userController.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { requireCsrf } from "../middleware/csrfMiddleware.js";

const router = Router();

router.use(authMiddleware.authenticate);

router.get("/me", asyncHandler(userController.getMe));
router.patch("/me", requireCsrf, asyncHandler(userController.updateMe));
router.patch("/me/preferences", requireCsrf, asyncHandler(userController.updatePreferences));
router.patch("/me/password", requireCsrf, asyncHandler(userController.changePassword));
router.delete("/me", requireCsrf, asyncHandler(userController.deleteMe));

export default router;
