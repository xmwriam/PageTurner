/** Stops the phone's screen from turning off while the remote is open (where the browser allows it). */

export function createScreenAwake() {
  let wanted = false;
  let lock = null;
  let requesting = false;

  async function acquire() {
    if (!wanted || lock || requesting || !navigator.wakeLock) return;
    requesting = true;
    try {
      const newLock = await navigator.wakeLock.request("screen");
      if (!wanted) {
        newLock.release().catch(() => {});
        return;
      }
      newLock.addEventListener("release", () => {
        if (lock === newLock) lock = null;
      });
      lock = newLock;
    } catch {
      /* refused (e.g. battery saver): the remote still works, the screen may just dim */
    } finally {
      requesting = false;
    }
  }

  // The browser drops the lock whenever the page is hidden, so ask again when it returns.
  document.addEventListener("visibilitychange", () => {
    if (wanted && document.visibilityState === "visible") acquire();
  });

  return {
    start() {
      wanted = true;
      acquire();
    },
    stop() {
      wanted = false;
      const old = lock;
      lock = null;
      old?.release().catch(() => {});
    },
  };
}
