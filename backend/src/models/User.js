import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { isValidTimeZone } from "@adhd-planner/core";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254
    },
    passwordHash: { type: String },
    googleId: { type: String },
    avatar: { type: String },
    authProviders: [{ type: String, enum: ["local", "google"], default: ["local"] }],
    timezone: {
      type: String,
      validate: {
        validator: isValidTimeZone,
        message: "Invalid IANA timezone"
      }
    },
    timeZone: {
      type: String,
      default: function () { return this.timezone || "UTC"; },
      validate: {
        validator: isValidTimeZone,
        message: "Invalid IANA timezone"
      }
    },
    timeZoneMode: { type: String, enum: ["automatic", "manual"] },
    locale: { type: String, default: "en-US", trim: true, maxlength: 35 },
    timeFormat: { type: String, enum: ["12h", "24h"], default: "24h" },
    preferences: {
      theme: { type: String, enum: ["light", "dark", "system"], default: "light" },
      accentColor: { type: String, default: "#71886d" },
      calmMode: { type: Boolean, default: false },
      notifications: { type: Boolean, default: true },
      energyPreferences: { type: mongoose.Schema.Types.Mixed, default: {} },
      preferredEnergy: {
        type: String,
        enum: ["low", "medium", "high"],
        default: "medium"
      },
      firstDayOfWeek: { type: Number, min: 0, max: 6, default: 1 },
      defaultPlanningPreferences: {
        type: mongoose.Schema.Types.Mixed,
        default: {}
      },
      suggestionPreferences: {
        energyLevel: {
          type: String,
          enum: ["low", "medium", "high"],
          default: "medium"
        },
        availableTime: {
          type: Number,
          min: 5,
          max: 1440,
          default: 30
        }
      }
    },
    isActive: { type: Boolean, default: true },
    emailVerified: { type: Boolean, default: false },
    lastLoginAt: { type: Date }
  },
  { timestamps: true }
);

// googleId is sparse so multiple users can have no Google linkage while
// still keeping uniqueness when a googleId is present.
userSchema.index({ googleId: 1 }, { unique: true, sparse: true });

userSchema.pre("validate", function (next) {
  if (this.isNew && !this.timeZoneMode) this.timeZoneMode = "automatic";
  next();
});

// Hash the password before saving whenever it is set or modified.
userSchema.pre("save", async function (next) {
  if (!this.isModified("passwordHash") || !this.passwordHash) {
    return next();
  }
  const salt = await bcrypt.genSalt(10);
  this.passwordHash = await bcrypt.hash(this.passwordHash, salt);
  next();
});

// Never return the password hash in API responses (JSON serialization).
userSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.passwordHash;
  obj.timeZone = obj.timeZone || obj.timezone || "UTC";
  obj.timeZoneMode = obj.timeZoneMode || "manual";
  delete obj.timezone;
  return obj;
};

// Compare a candidate plain-text password against the stored hash.
userSchema.methods.comparePassword = async function (candidatePassword) {
  if (!this.passwordHash) return false;
  return bcrypt.compare(candidatePassword, this.passwordHash);
};

export const User = mongoose.model("User", userSchema);
