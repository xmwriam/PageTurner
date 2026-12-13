/** Remembers where you stopped: always in this browser, and in your account when reading from the library. */
import { saveProgress } from "../lib/books-api.js";

const SYNC_DELAY_MS = 800; // wait for you to stop flipping before calling the server

export const localProgressKey = (book) => `reader:${book.title ?? ""}|${book.author ?? ""}`;

export const loadLocalPosition = (store, book) => store.get(localProgressKey(book), null);

/**
 * @param {{ store: object, book: object, remote?: { supabase: object, userId: string, bookId: string } | null }} options
 */
export function createProgressSaver({ store, book, remote = null }) {
  const key = localProgressKey(book);
  let timer = null;

  return {
    /** @param {{ chapter: number, anchor: number }} position */
    save(position) {
      store.set(key, position);
      if (!remote) return;

      clearTimeout(timer);
      timer = setTimeout(() => {
        saveProgress(remote.supabase, { userId: remote.userId, bookId: remote.bookId, ...position }).catch((error) =>
          console.warn("Couldn’t sync reading progress:", error.message),
        );
      }, SYNC_DELAY_MS);
    },
  };
}
