/**
 * Keeps the laptop screen from sleeping while you read with a phone remote.
 * (You're not touching the laptop, so it would otherwise think you've left.)
 *
 * Rules:
 *  - Hold the screen awake only while something is "in use" (a remote is connected, or auto-turn runs).
 *  - Let go after `idleMs` without any page turn or key press, so walking away doesn't keep it on all night.
 *  - Any activity grabs the lock again.
 *
 * Uses the browser's Screen Wake Lock API, which only exists on https and localhost pages.
 *
 * status(): "off" | "awake" | "pending" | "idle" | "unsupported"
 */

export const AWAKE_IDLE_MS = 20 * 60 * 1000;

/**
 * @param {{
 *   isInUse: () => boolean,
 *   onStatusChange?: (status: string) => void,
 *   idleMs?: number,
 *   wakeLock?: { request: (type: string) => Promise<any> } | undefined,
 *   now?: () => number
 * }} options  `wakeLock` and `now` can be replaced in tests.
 */
export function createKeepAwake({
  isInUse,
  onStatusChange = () => {},
  idleMs = AWAKE_IDLE_MS,
  wakeLock = globalThis.navigator?.wakeLock,
  now = () => Date.now(),
}) {
  let lock = null; // the active wake lock, if we hold one
  let requesting = false;
  let lastActivity = now();
  let lastReportedStatus = null;

  const shouldStayAwake = () => isInUse() && now() - lastActivity < idleMs;

  function status() {
    if (!isInUse()) return "off";
    if (lock) return "awake";
    if (!wakeLock) return "unsupported";
    return shouldStayAwake() ? "pending" : "idle";
  }

  function reportStatus() {
    const current = status();
    if (current === lastReportedStatus) return;
    lastReportedStatus = current;
    onStatusChange(current);
  }

  async function acquire() {
    if (lock || requesting || !wakeLock) return;
    requesting = true;
    try {
      const newLock = await wakeLock.request("screen");
      // If usage ended or we went idle while awaiting the lock, release it immediately.
      if (!shouldStayAwake()) {
        newLock.release().catch(() => {});
        return;
      }
      // The browser drops the lock by itself when the tab is hidden; remember that.
      newLock.addEventListener("release", () => {
        if (lock === newLock) {
          lock = null;
          reportStatus();
        }
      });
      lock = newLock;
    } catch (error) {
      console.warn("Wake lock refused:", error.message);
    } finally {
      requesting = false;
    }
  }

  function release() {
    if (!lock) return;
    const old = lock;
    lock = null;
    old.release().catch(() => {});
  }

  return {
    status,
    /** Call regularly and whenever something relevant changes. */
    async tick() {
      if (shouldStayAwake()) await acquire();
      else release();
      reportStatus();
    },
    /** Call on every page turn, key press or remote command. */
    async markActive() {
      lastActivity = now();
      if (shouldStayAwake()) await acquire();
      reportStatus();
    },
  };
}
