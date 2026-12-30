import { Router } from "express";
import { taskController } from "../controllers/taskController.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { requireCsrf } from "../middleware/csrfMiddleware.js";

const router = Router();

router.use(authMiddleware.authenticate);

router.get("/", asyncHandler(taskController.list));
router.post("/", requireCsrf, asyncHandler(taskController.create));
router.get("/suggestions", asyncHandler(taskController.suggestions));
router.get("/categories", asyncHandler(taskController.categories));
router.post("/recurring/generate", requireCsrf, asyncHandler(taskController.generateRecurring));
router.delete("/", requireCsrf, asyncHandler(taskController.removeAll));
router.get("/:id", asyncHandler(taskController.getById));
router.patch("/:id", requireCsrf, asyncHandler(taskController.update));
router.delete("/:id", requireCsrf, asyncHandler(taskController.remove));
router.post("/:id/skip", requireCsrf, asyncHandler(taskController.skip));
router.post("/:id/reschedule", requireCsrf, asyncHandler(taskController.reschedule));

export default router;
