/** Stops the phone's screen from turning off while the remote is open (where the browser allows it). */

export function createScreenAwake() {
  let wanted = false;
  let lock = null;

  async function acquire() {
    try {
      if (navigator.wakeLock) lock = await navigator.wakeLock.request("screen");
    } catch {
      /* refused (e.g. battery saver): the remote still works, the screen may just dim */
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
      lock?.release().catch(() => {});
      lock = null;
    },
  };
}
