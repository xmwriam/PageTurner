/** Registers the offline Service Worker and tracks browser online/offline transitions. */

export function registerServiceWorker() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  // Avoid caching stale dev HMR modules during Vite dev mode unless explicitly supported.
  if (import.meta.env?.DEV) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch((error) => {
      console.warn("Service worker registration failed:", error.message);
    });
  });
}

export const isOnline = () => (typeof navigator === "undefined" ? true : navigator.onLine !== false);

/**
 * Listens for browser connectivity changes.
 * @param {{ onOnline?: () => void, onOffline?: () => void }} handlers
 * @returns {() => void} unsubscribe
 */
export function watchConnectivity({ onOnline = () => {}, onOffline = () => {} }) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("online", onOnline);
  window.addEventListener("offline", onOffline);
  return () => {
    window.removeEventListener("online", onOnline);
    window.removeEventListener("offline", onOffline);
  };
}
