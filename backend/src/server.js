import app from "./app.js";
import { env, validateAuthConfig } from "./config/env.js";
import { connectDatabase } from "./config/database.js";

validateAuthConfig();

try {
  await connectDatabase();
  app.listen(env.port, () => {
    console.log(`ADHD Planner API listening on http://localhost:${env.port}`);
  });
} catch (error) {
  console.error("Failed to start API:", error);
  process.exit(1);
}
