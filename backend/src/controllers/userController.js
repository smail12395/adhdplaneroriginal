import { userService } from "../services/userService.js";

export const userController = {
  async getMe(req, res) {
    const user = await userService.getMe(req.user._id);
    res.json({ data: { user } });
  },

  async updateMe(req, res) {
    const user = await userService.updateMe(req.user._id, req.body);
    res.json({ data: { user } });
  },

  async updatePreferences(req, res) {
    const user = await userService.updatePreferences(req.user._id, req.body);
    res.json({ data: { user } });
  },

  async changePassword(req, res) {
    await userService.changePassword(req.user._id, req.body);
    res.json({ data: { message: "Password updated" } });
  },

  async deleteMe(req, res) {
    await userService.deleteMe(req.user._id);
    res.status(204).end();
  }
};
