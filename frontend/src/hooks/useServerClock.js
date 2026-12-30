import { useSyncExternalStore } from "react";
import { serverClock } from "../lib/serverClock.js";

export function useServerClock() {
  return useSyncExternalStore(serverClock.subscribe, serverClock.version, serverClock.version);
}
