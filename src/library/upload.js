/** Turns chosen files into books (with covers) and saves them to the library, one at a time. */
import { extractBookAndCover } from "../extract/index.js";
import { toCoverJpeg } from "../lib/image.js";
import { saveBook } from "../lib/books-api.js";
import { offlineStore } from "../lib/offline-db.js";

/**
 * @param {{
 *   files: File[], supabase: object, userId: string,
 *   offline?: ReturnType<import("../lib/offline-db.js").createMemoryOfflineStore>,
 *   onStatus: (text: string) => void,
 *   onBookAdded: (book: object) => Promise<void> | void,
 *   onFailed?: (fileName: string, message: string) => void
 * }} options
 */
export async function uploadFiles({
  files,
  supabase,
  userId,
  offline = offlineStore,
  onStatus,
  onBookAdded,
  onFailed = () => {},
}) {
  for (const file of files) {
    try {
      const { book, coverImage } = await extractBookAndCover(file, {
        onProgress: (message) => onStatus(`${file.name}: ${message}`),
      });
      onStatus(`${file.name}: saving…`);
      const cover = coverImage ? await toCoverJpeg(coverImage) : null; // null = generated cover
      const bookId = await saveBook(supabase, userId, book, cover);
      await offline.cacheBookContent(bookId, userId, book).catch(() => {});
      onStatus("");
      await onBookAdded(book);
    } catch (error) {
      onStatus("");
      onFailed(file.name, error.message); // one bad file shouldn't stop the others
    }
  }
}
