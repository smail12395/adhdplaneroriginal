import { Router } from "express";
import { timeBlockController } from "../controllers/timeBlockController.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { requireCsrf } from "../middleware/csrfMiddleware.js";

const router = Router();

router.use(authMiddleware.authenticate);
router.get("/", asyncHandler(timeBlockController.list));
router.post("/", requireCsrf, asyncHandler(timeBlockController.create));
router.patch("/:id", requireCsrf, asyncHandler(timeBlockController.update));
router.delete("/:id", requireCsrf, asyncHandler(timeBlockController.remove));

export default router;
