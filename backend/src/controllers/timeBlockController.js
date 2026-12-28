import { timeBlockService } from "../services/timeBlockService.js";

export const timeBlockController = {
  async list(req, res) {
    const blocks = await timeBlockService.list(req.query, req.user._id);
    res.json({ data: blocks });
  },

  async create(req, res) {
    const block = await timeBlockService.create(req.body, req.user._id);
    res.status(201).json({ data: block });
  },

  async update(req, res) {
    const block = await timeBlockService.update(
      req.params.id,
      req.body,
      req.user._id
    );
    if (!block) return res.status(404).json({ error: "Time block not found" });
    res.json({ data: block });
  },

  async remove(req, res) {
    const block = await timeBlockService.remove(req.params.id, req.user._id);
    if (!block) return res.status(404).json({ error: "Time block not found" });
    res.status(204).end();
  }
};
