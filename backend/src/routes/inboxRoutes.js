import { Router } from "express";
import { inboxController } from "../controllers/inboxController.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { requireCsrf } from "../middleware/csrfMiddleware.js";

const router = Router();

router.use(authMiddleware.authenticate);
router.get("/", asyncHandler(inboxController.list));
router.post("/", requireCsrf, asyncHandler(inboxController.create));
router.patch("/:id", requireCsrf, asyncHandler(inboxController.update));
router.delete("/:id", requireCsrf, asyncHandler(inboxController.remove));
router.post("/:id/convert", requireCsrf, asyncHandler(inboxController.convert));

export default router;
