import { Router } from "express";
import { plannerController } from "../controllers/plannerController.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { authMiddleware } from "../middleware/authMiddleware.js";

const router = Router();

router.use(authMiddleware.authenticate);
router.get("/today", asyncHandler(plannerController.today));
router.get("/week", asyncHandler(plannerController.week));
router.get("/recovery", asyncHandler(plannerController.recovery));

export default router;
