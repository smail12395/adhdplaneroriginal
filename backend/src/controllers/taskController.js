import { taskService } from "../services/taskService.js";

export const taskController = {
  async removeAll(req, res) {
    const result = await taskService.removeAll(req.user._id);
    res.json({ data: { deletedCount: result.deletedCount } });
  },
  async list(req, res) {
    if (req.query.includeMeta === "true") {
      const result = await taskService.listPage(req.query, req.user._id);
      return res.json({ data: result.tasks, meta: result.meta });
    }
    const tasks = await taskService.list(req.query, req.user._id);
    res.json({ data: tasks });
  },

  async create(req, res) {
    const task = await taskService.create(req.body, req.user._id);
    res.status(201).json({ data: task });
  },

  async getById(req, res) {
    const task = await taskService.getById(req.params.id, req.user._id);
    if (!task) return res.status(404).json({ error: "Task not found" });
    res.json({ data: task });
  },

  async update(req, res) {
    const task = await taskService.update(
      req.params.id,
      req.body,
      req.user._id,
      req.query.scope
    );
    if (!task) return res.status(404).json({ error: "Task not found" });
    res.json({ data: task });
  },

  async remove(req, res) {
    const task = await taskService.remove(req.params.id, req.user._id);
    if (!task) return res.status(404).json({ error: "Task not found" });
    res.status(204).end();
  },

  async suggestions(req, res) {
    const suggestions = await taskService.suggestions(
      {
        energyLevel: req.query.energyLevel,
        availableMinutes: req.query.availableMinutes
          ? Number(req.query.availableMinutes)
          : undefined
      },
      req.user._id
    );
    res.json({ data: suggestions });
  },

  async skip(req, res) {
    const task = await taskService.skip(req.params.id, req.user._id);
    if (!task) return res.status(404).json({ error: "Task not found" });
    res.json({ data: task });
  },

  async reschedule(req, res) {
    const task = await taskService.reschedule(
      req.params.id,
      req.body,
      req.user._id
    );
    if (!task) return res.status(404).json({ error: "Task not found" });
    res.json({ data: task });
  },

  async generateRecurring(req, res) {
    const result = await taskService.generateRecurring(
      req.body,
      req.user._id,
      req.user.timeZone || req.user.timezone
    );
    res.json({ data: result });
  },

  async categories(req, res) {
    const categories = await taskService.listCategories(req.user._id);
    res.json({ data: categories });
  }
};
