import { plannerService } from "../services/plannerService.js";

export const plannerController = {
  async today(req, res) {
    const date = req.query.date ? new Date(req.query.date) : new Date();
    const result = await plannerService.today(req.user, date);
    res.json({
      data: {
        range: {
          start: result.range.start,
          end: result.range.end
        },
        tasks: result.tasks
      }
    });
  },

  async week(req, res) {
    const date = req.query.date ? new Date(req.query.date) : new Date();
    const result = await plannerService.week(req.user, date);
    res.json({
      data: {
        range: {
          start: result.range.start,
          end: result.range.end
        },
        tasks: result.tasks
      }
    });
  },

  async recovery(req, res) {
    const date = req.query.date ? new Date(req.query.date) : new Date();
    const result = await plannerService.recovery(req.user, date);
    res.json({
      data: {
        today: result.today,
        tasks: result.tasks
      }
    });
  }
};
