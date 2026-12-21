/** Remembers where you stopped: always in this browser, and in your account when reading from the library. */
import { saveProgress } from "../lib/books-api.js";

const SYNC_DELAY_MS = 800; // wait for you to stop flipping before calling the server

export const localProgressKey = (book, bookId = null) =>
  bookId ? `reader:id:${bookId}` : `reader:${book.title ?? ""}|${book.author ?? ""}`;

export const loadLocalPosition = (store, book, bookId = null) =>
  store.get(localProgressKey(book, bookId), null) ?? (bookId ? store.get(localProgressKey(book), null) : null);

/**
 * @param {{ store: object, book: object, remote?: { supabase: object, userId: string, bookId: string } | null }} options
 */
export function createProgressSaver({ store, book, remote = null }) {
  const key = localProgressKey(book, remote?.bookId ?? null);
  let timer = null;
  let pending = null;

  function send(position) {
    if (!remote) return;
    saveProgress(remote.supabase, { userId: remote.userId, bookId: remote.bookId, ...position }).catch((error) =>
      console.warn("Couldn’t sync reading progress:", error.message),
    );
  }

  return {
    /** @param {{ chapter: number, anchor: number }} position */
    save(position) {
      store.set(key, position);
      if (!remote) return;

      pending = position;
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
