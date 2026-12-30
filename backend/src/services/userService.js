import { User } from "../models/User.js";
import { Task } from "../models/Task.js";
import { Notification } from "../models/Notification.js";
import { RefreshToken } from "../models/RefreshToken.js";
import { authService } from "./authService.js";
import {
  profileUpdateSchema,
  preferencesUpdateSchema,
  passwordUpdateSchema
} from "@adhd-planner/core";

function toPublicUser(user) {
  const data = user.toJSON();
  data.hasPassword = Boolean(user.passwordHash);
    data.timeZone = data.timeZone || data.timezone || "UTC";
  data.preferences = data.preferences || {};
  return data;
}

function mergePreferences(user, preferences) {
  const current = user.preferences?.toObject?.() || user.preferences || {};
  user.preferences = { ...current, ...preferences };
}

export const userService = {
  async getMe(userId) {
    const user = await User.findById(userId);
    if (!user) {
      const error = new Error("User not found");
      error.statusCode = 404;
      throw error;
    }
    return toPublicUser(user);
  },

  async updateMe(userId, input) {
    const data = profileUpdateSchema.parse(input);
    const user = await User.findById(userId);
    if (!user) {
      const error = new Error("User not found");
      error.statusCode = 404;
      throw error;
    }

    if (data.name !== undefined) user.name = data.name;
    if (data.avatar !== undefined) user.avatar = data.avatar;
    if (data.timeZone !== undefined) {
      user.timeZone = data.timeZone;
      user.timezone = undefined;
    }
    if (data.timeZoneMode !== undefined) user.timeZoneMode = data.timeZoneMode;
    else if (data.timeZone !== undefined) user.timeZoneMode = "manual";
    if (data.locale !== undefined) user.locale = data.locale;
    if (data.timeFormat !== undefined) user.timeFormat = data.timeFormat;
    if (data.preferences) mergePreferences(user, data.preferences);

    await user.save();
    return toPublicUser(user);
  },

  async updatePreferences(userId, input) {
    const data = preferencesUpdateSchema.parse(input);
    if (data.detectedTimeZone !== undefined) {
      // A device can synchronize only while the account remains in automatic mode.
      const updated = await User.findOneAndUpdate(
        { _id: userId, timeZoneMode: "automatic" },
        { $set: { timeZone: data.detectedTimeZone }, $unset: { timezone: "" } },
        { new: true, runValidators: true }
      );
      return toPublicUser(updated || await User.findById(userId));
    }
    const user = await User.findById(userId);
    if (!user) {
      const error = new Error("User not found");
      error.statusCode = 404;
      throw error;
    }

    if (data.timeZone !== undefined) {
      user.timeZone = data.timeZone;
      user.timezone = undefined;
    }
    if (data.timeZoneMode !== undefined) user.timeZoneMode = data.timeZoneMode;
    else if (data.timeZone !== undefined) user.timeZoneMode = "manual";
    if (data.locale !== undefined) user.locale = data.locale;
    if (data.timeFormat !== undefined) user.timeFormat = data.timeFormat;
    if (data.preferences) mergePreferences(user, data.preferences);

    await user.save();
    return toPublicUser(user);
  },

  async changePassword(userId, input) {
    const data = passwordUpdateSchema.parse(input);
    const user = await User.findById(userId);
    if (!user || !user.passwordHash) {
      const error = new Error("Password change is not available for this account");
      error.statusCode = 403;
      throw error;
    }

    const valid = await user.comparePassword(data.currentPassword);
    if (!valid) {
      const error = new Error("Current password is incorrect");
      error.statusCode = 401;
      throw error;
    }

    user.passwordHash = data.newPassword;
    await user.save();
  },

  async logoutAll(userId) {
    await authService.logoutAll(userId);
  },

  async deleteMe(userId) {
    await Task.deleteMany({ userId });
    await Notification.deleteMany({ user: userId });
    await RefreshToken.deleteMany({ userId });
    await User.findByIdAndDelete(userId);
  }
};
