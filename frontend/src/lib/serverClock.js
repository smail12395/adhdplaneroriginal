// A server sample anchors the clock to monotonic browser elapsed time.
export function createServerClock({ wallNow = Date.now, monotonicNow = () => performance.now() } = {}) {
  let anchor = null;
  let version = 0;
  const listeners = new Set();
  return {
    now: () => anchor ? anchor.server + monotonicNow() - anchor.mono : wallNow(),
    sample(serverTime, sent, received) {
      const timestamp = Date.parse(serverTime);
      if (!Number.isFinite(timestamp) || received < sent) return false;
      anchor = { server: timestamp + (received - sent) / 2, mono: received };
      version++;
      listeners.forEach(listener => listener());
      return true;
    },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    version: () => version
  };
}

export const serverClock = createServerClock();
export const currentDate = () => new Date(serverClock.now());
