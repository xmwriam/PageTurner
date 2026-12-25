/** Remembers where you stopped: always in this browser, durably queued in IndexedDB, and synced to Supabase. */
import { saveProgress } from "../lib/books-api.js";
import { isOnline } from "../lib/pwa.js";

const SYNC_DELAY_MS = 800; // wait for you to stop flipping before calling the server

export const localProgressKey = (book, bookId = null) =>
  bookId ? `reader:id:${bookId}` : `reader:${book.title ?? ""}|${book.author ?? ""}`;

export const loadLocalPosition = (store, book, bookId = null) =>
  store.get(localProgressKey(book, bookId), null) ?? (bookId ? store.get(localProgressKey(book), null) : null);

/**
 * @param {{
 *   store: object,
 *   book: object,
 *   remote?: { supabase: object, userId: string, bookId: string } | null,
 *   offline?: ReturnType<import("../lib/offline-db.js").createMemoryOfflineStore> | null
 * }} options
 */
export function createProgressSaver({ store, book, remote = null, offline = null }) {
  const key = localProgressKey(book, remote?.bookId ?? null);
  let timer = null;
  let pending = null;

  function send(entry) {
    if (!remote || !isOnline()) return;
    saveProgress(remote.supabase, {
      userId: remote.userId,
      bookId: remote.bookId,
      chapter: entry.chapter,
      anchor: entry.anchor,
      updatedAt: entry.updatedAt,
    })
      .then(() => offline?.removePendingProgress(remote.bookId, entry.updatedAt))
      .catch((error) => console.warn("Deferred progress sync (kept in offline queue):", error.message));
  }

  return {
    /** @param {{ chapter: number, anchor: number }} position */
    save(position) {
      const updatedAt = new Date().toISOString();
      store.set(key, { ...position, updated_at: updatedAt });
      if (!remote) return;

      const entry = { chapter: position.chapter, anchor: position.anchor, updatedAt };
      offline
        ?.enqueueProgress({ bookId: remote.bookId, userId: remote.userId, ...entry })
        .catch((error) => console.warn("Couldn’t queue offline progress:", error?.message ?? error));

      pending = entry;
      clearTimeout(timer);
      timer = setTimeout(() => {
        const toSend = pending;
        pending = null;
        timer = null;
        if (toSend) send(toSend);
      }, SYNC_DELAY_MS);
    },
    /** Sends any queued remote progress immediately (e.g. before leaving or switching books). */
    flush() {
      if (!pending) return;
      clearTimeout(timer);
      timer = null;
      const toSend = pending;
      pending = null;
      send(toSend);
    },
  };
}
