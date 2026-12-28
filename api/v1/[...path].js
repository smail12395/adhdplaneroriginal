import app from "../../backend/src/app.js";
import { connectDatabase } from "../../backend/src/config/database.js";

let dbReady;

export default async function handler(req, res) {
  dbReady ??= connectDatabase();
  await dbReady;
  return app(req, res);
}
