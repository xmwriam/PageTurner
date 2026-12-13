/**
 * Everything that talks to Supabase about books and reading progress.
 * Rows live in the `books` and `progress` tables; the extracted text lives in the private
 * `books` storage bucket (see supabase/migrations/001_library.sql).
 */
import { generateUuid } from "./uuid.js";
import { countParagraphs } from "../shared/book-shape.js";

const BUCKET = "books";

/** Supabase returns { data, error } instead of throwing; this turns errors into exceptions. */
function unwrap({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

export async function listBooks(supabase) {
  return unwrap(await supabase.from("books").select("*").order("created_at", { ascending: false }));
}

/** @returns {Promise<Record<string, { book_id: string, chapter: number }>>} keyed by book id */
export async function listProgress(supabase) {
  const rows = unwrap(await supabase.from("progress").select("book_id,chapter"));
  return Object.fromEntries(rows.map((row) => [row.book_id, row]));
}

/** Stores the extracted text, then the database row. Cleans up the file if the row fails. */
export async function saveBook(supabase, userId, book) {
  const id = generateUuid();
  const path = `${userId}/${id}.json`;
  const file = new Blob([JSON.stringify(book)], { type: "application/json" });
  unwrap(await supabase.storage.from(BUCKET).upload(path, file));

  try {
    unwrap(
      await supabase.from("books").insert({
        id,
        title: book.title,
        author: book.author,
        format: book.format,
        chapter_count: book.chapters.length,
        para_count: countParagraphs(book),
        content_path: path,
      }),
    );
  } catch (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    throw error;
  }
  return id;
}

export async function deleteBook(supabase, bookRow) {
  await supabase.storage.from(BUCKET).remove([bookRow.content_path]);
  unwrap(await supabase.from("books").delete().eq("id", bookRow.id));
}

/** @returns the book's database row, or null if it doesn't exist (or isn't yours) */
export async function fetchBookRow(supabase, bookId) {
  return unwrap(await supabase.from("books").select("*").eq("id", bookId).maybeSingle());
}

export async function downloadBookContent(supabase, bookRow) {
  const blob = unwrap(await supabase.storage.from(BUCKET).download(bookRow.content_path));
  return JSON.parse(await blob.text());
}

/** @returns {Promise<{ chapter: number, anchor: number } | null>} */
export async function fetchProgress(supabase, bookId) {
  return unwrap(await supabase.from("progress").select("chapter,anchor").eq("book_id", bookId).maybeSingle());
}

export async function saveProgress(supabase, { userId, bookId, chapter, anchor }) {
  unwrap(
    await supabase.from("progress").upsert({
      user_id: userId,
      book_id: bookId,
      chapter,
      anchor,
      updated_at: new Date().toISOString(),
    }),
  );
}
