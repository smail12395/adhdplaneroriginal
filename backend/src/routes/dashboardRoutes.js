import { Router } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import { taskService } from "../services/taskService.js";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { plannerService } from "../services/plannerService.js";

const router = Router();

router.use(authMiddleware.authenticate);

router.get("/", asyncHandler(async (req, res) => {
  const tasks = await taskService.list({ limit: 100 }, req.user._id);
  const todayResult = await plannerService.today(req.user);

  res.json({
    data: {
      summary: {
        total: tasks.length,
        completed: tasks.filter((task) => task.status === "completed").length,
        inProgress: tasks.filter((task) => task.status === "in-progress").length
      },
      todayTasks: todayResult.tasks
    }
  });
}));

export default router;
