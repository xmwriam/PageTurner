/** Getting a Book into the reader: from your library (online or IndexedDB cache) or a local .json file. */
import { fetchBookRow, downloadBookContent, fetchProgress, saveProgress } from "../lib/books-api.js";
import { offlineStore } from "../lib/offline-db.js";
import { isOnline } from "../lib/pwa.js";
import { resolveProgressConflict } from "../lib/sync-queue.js";
import { isBook } from "../shared/book-shape.js";

/** Thrown when the library needs a login; the page sends the person to the sign-in screen. */
export class SignInRequiredError extends Error {
  name = "SignInRequiredError";
}

/**
 * Loads a library book, caching its content in IndexedDB for instant/offline re-opening and
 * resolving any pending offline progress against Supabase using timestamps.
 *
 * @returns {Promise<{
 *   book: object,
 *   userId: string | null,
 *   saved: { chapter: number, anchor: number, updated_at?: string | null } | null,
 *   fromCache: boolean
 * }>}
 */
export async function loadLibraryBook(supabase, bookId, { offline = offlineStore, online = isOnline() } = {}) {
  const [cached, pending] = await Promise.all([offline.getCachedBookContent(bookId), offline.getPendingProgress(bookId)]);

  const openFromCache = () => {
    if (!cached || !isBook(cached.book)) return null;
    return {
      book: cached.book,
      userId: cached.userId ?? null,
      saved: pending ? { chapter: pending.chapter, anchor: pending.anchor, updated_at: pending.updatedAt } : null,
      fromCache: true,
    };
  };

  if (!online || !supabase) {
    const offlineResult = openFromCache();
    if (offlineResult) return offlineResult;
    throw new Error("You’re offline and this book hasn’t been saved to this device yet.");
  }

  let session;
  let sessionError;
  try {
    ({
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession());
  } catch (error) {
    const offlineResult = openFromCache();
    if (offlineResult) return offlineResult;
    throw error;
  }
  if (sessionError) {
    const offlineResult = openFromCache();
    if (offlineResult) return offlineResult;
  }
  if (!session) throw new SignInRequiredError("Please sign in first.");

  const userId = session.user.id;
  let book = cached && isBook(cached.book) && (!cached.userId || cached.userId === userId) ? cached.book : null;
  let fromCache = Boolean(book);

  if (!book) {
    let row;
    try {
      row = await fetchBookRow(supabase, bookId);
    } catch (error) {
      const offlineResult = openFromCache();
      if (offlineResult) return offlineResult;
      throw error;
    }
    if (!row) throw new Error("That book wasn’t found in your library.");

    try {
      book = await downloadBookContent(supabase, row);
    } catch (error) {
      throw new Error(
        error instanceof SyntaxError ? "The stored book file is damaged." : `Couldn’t download the book: ${error.message}`,
      );
    }
    if (!isBook(book)) throw new Error("The stored book file is damaged.");
    await offline.cacheBookContent(bookId, userId, book);
  }

  let remoteProgress = null;
  try {
    remoteProgress = await fetchProgress(supabase, bookId);
  } catch (error) {
    console.warn("Couldn’t fetch remote progress, using local:", error?.message ?? error);
  }

  const resolved = resolveProgressConflict(pending, remoteProgress);
  if (pending && resolved.winner === "local") {
    saveProgress(supabase, {
      userId,
      bookId,
      chapter: pending.chapter,
      anchor: pending.anchor,
      updatedAt: pending.updatedAt,
    })
      .then(() => offline.removePendingProgress(bookId, pending.updatedAt))
      .catch(() => {});
  } else if (pending && resolved.winner === "remote") {
    offline.removePendingProgress(bookId, pending.updatedAt).catch(() => {});
  }

  return {
    book,
    userId,
    saved: resolved.progress,
    fromCache,
  };
}

/** Reads a .json file produced by the extractor. */
export async function readBookFile(file) {
  let book;
  try {
    book = JSON.parse(await file.text());
  } catch {
    book = null;
  }
  if (!isBook(book)) throw new Error("That file doesn’t look like a book (expected the extractor’s JSON). Try another.");
  return book;
}
