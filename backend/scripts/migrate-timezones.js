import mongoose from "mongoose";
import { isValidTimeZone } from "@adhd-planner/core";
import { connectDatabase } from "../src/config/database.js";
import { User } from "../src/models/User.js";

const apply = process.argv.includes("--apply");
const preference = process.argv.includes("--prefer-legacy") ? "legacy" :
  process.argv.includes("--prefer-canonical") ? "canonical" : null;
const stats = { examined: 0, planned: 0, conflicts: 0, invalid: 0, modified: 0 };

try {
  if (!await connectDatabase()) throw new Error("Database connection is required");
  const collection = User.collection;
  const cursor = collection.find({}, { projection: { timeZone: 1, timezone: 1, timeZoneMode: 1 } });
  let operations = [];
  async function flush() {
    if (apply && operations.length) {
      const result = await collection.bulkWrite(operations, { ordered: false });
      stats.modified += result.modifiedCount;
    }
    operations = [];
  }
  for await (const user of cursor) {
    stats.examined++;
    const canonical = user.timeZone;
    const legacy = user.timezone;
    if ((canonical && !isValidTimeZone(canonical)) || (legacy && !isValidTimeZone(legacy))) {
      stats.invalid++;
      continue;
    }
    if (canonical && legacy && canonical !== legacy) {
      stats.conflicts++;
      if (!preference) continue;
    }
    const zone = canonical && legacy && preference === "legacy" ? legacy : canonical || legacy || "UTC";
    const mode = user.timeZoneMode || "manual";
    if (canonical === zone && !("timezone" in user) && user.timeZoneMode === mode) continue;
    stats.planned++;
    const match = { _id: user._id };
    for (const field of ["timeZone", "timezone", "timeZoneMode"]) {
      match[field] = field in user ? user[field] : { $exists: false };
    }
    operations.push({ updateOne: { filter: match, update: {
      $set: { timeZone: zone, timeZoneMode: mode }, $unset: { timezone: "" }
    } } });
    if (operations.length >= 500) await flush();
  }
  await flush();
  console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", ...stats }, null, 2));
} finally {
  await mongoose.disconnect();
}
