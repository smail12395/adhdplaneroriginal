// Vercel serverless entry point. Configure the project root/build settings
// according to the chosen monorepo deployment layout.
import app from "../src/app.js";
import { connectDatabase } from "../src/config/database.js";

let dbReady;

export default async function handler(req, res) {
  dbReady ??= connectDatabase();
  await dbReady;
  return app(req, res);
}
