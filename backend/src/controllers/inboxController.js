import { inboxService } from "../services/inboxService.js";

export const inboxController = {
  async list(req, res) {
    const items = await inboxService.list(req.query, req.user._id);
    res.json({ data: items });
  },

  async create(req, res) {
    const item = await inboxService.create(req.body, req.user._id);
    res.status(201).json({ data: item });
  },

  async update(req, res) {
    const item = await inboxService.update(req.params.id, req.body, req.user._id);
    if (!item) return res.status(404).json({ error: "Inbox item not found" });
    res.json({ data: item });
  },

  async remove(req, res) {
    const item = await inboxService.remove(req.params.id, req.user._id);
    if (!item) return res.status(404).json({ error: "Inbox item not found" });
    res.status(204).end();
  },

  async convert(req, res) {
    const task = await inboxService.convert(req.params.id, req.body, req.user._id);
    if (!task) return res.status(404).json({ error: "Inbox item not found" });
    res.status(201).json({ data: task });
  }
};
