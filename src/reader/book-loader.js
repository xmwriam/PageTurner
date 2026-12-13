/** Getting a Book into the reader: from your library (signed in) or from a local .json file. */
import { fetchBookRow, downloadBookContent, fetchProgress } from "../lib/books-api.js";
import { isBook } from "../shared/book-shape.js";

/** Thrown when the library needs a login; the page sends the person to the sign-in screen. */
export class SignInRequiredError extends Error {
  name = "SignInRequiredError";
}

/** @returns {Promise<{ book: object, userId: string, saved: { chapter: number, anchor: number } | null }>} */
export async function loadLibraryBook(supabase, bookId) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new SignInRequiredError("Please sign in first.");

  const row = await fetchBookRow(supabase, bookId);
  if (!row) throw new Error("That book wasn’t found in your library.");

  let book;
  try {
    book = await downloadBookContent(supabase, row);
  } catch (error) {
    throw new Error(
      error instanceof SyntaxError ? "The stored book file is damaged." : `Couldn’t download the book: ${error.message}`,
    );
  }
  if (!isBook(book)) throw new Error("The stored book file is damaged.");

  const progress = await fetchProgress(supabase, bookId);
  return {
    book,
    userId: session.user.id,
    saved: progress ? { chapter: progress.chapter, anchor: progress.anchor } : null,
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
