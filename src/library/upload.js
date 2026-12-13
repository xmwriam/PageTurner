/** Turns chosen files into books and saves them to the library, one at a time. */
import { extractBook } from "../extract/index.js";
import { saveBook } from "../lib/books-api.js";

/**
 * @param {{
 *   files: File[], supabase: object, userId: string,
 *   onStatus: (text: string) => void,
 *   onBookAdded: () => Promise<void> | void
 * }} options
 */
export async function uploadFiles({ files, supabase, userId, onStatus, onBookAdded }) {
  for (const file of files) {
    try {
      const book = await extractBook(file, { onProgress: (message) => onStatus(`${file.name}: ${message}`) });
      onStatus(`${file.name}: saving…`);
      await saveBook(supabase, userId, book);
      onStatus(`Added “${book.title}”`);
      await onBookAdded();
    } catch (error) {
      onStatus(`${file.name}: ${error.message}`); // one bad file shouldn't stop the others
    }
  }
}
