import mongoose from "mongoose";
import dns from "node:dns";
import { env } from "./env.js";

let connectionPromise;

function isSrvDnsFailure(error) {
  return error?.code === "ECONNREFUSED" && error?.syscall === "querySrv";
}

function configureDnsFallback() {
  const servers = env.mongodbDnsServers
    .split(",")
    .map((server) => server.trim())
    .filter(Boolean);

  if (servers.length === 0) return false;

  try {
    dns.setServers(servers);
    return true;
  } catch {
    return false;
  }
}

async function openConnection() {
  try {
    await mongoose.connect(env.mongoUri, {
      serverSelectionTimeoutMS: 5000,
      maxPoolSize: 5
    });
  } catch (error) {
    if (
      env.nodeEnv !== "production" &&
      isSrvDnsFailure(error) &&
      configureDnsFallback()
    ) {
      await mongoose.connect(env.mongoUri, {
        serverSelectionTimeoutMS: 5000,
        maxPoolSize: 5
      });
      return;
    }
    throw error;
  }
}

export async function connectDatabase() {
  if (!env.mongoUri) {
    console.warn("MONGODB_URI is not set; database-backed routes will be unavailable.");
    return false;
  }

  if (mongoose.connection.readyState === 1) return true;

  // Reuse the connection in serverless environments when the runtime is warm.
  if (!connectionPromise) {
    connectionPromise = openConnection().catch((error) => {
      connectionPromise = undefined;
      throw error;
    });
  }

  await connectionPromise;
  return true;
}
