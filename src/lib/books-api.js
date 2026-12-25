/**
 * Everything that talks to Supabase about books and reading progress.
 * Rows live in the `books` and `progress` tables; the extracted text lives in the private
 * `books` storage bucket (see supabase/migrations/001_library.sql).
 */
import { generateUuid } from "./uuid.js";
import { countParagraphs } from "../shared/book-shape.js";

const BUCKET = "books";
const SIGNED_URL_SECONDS = 60 * 60; // cover links are private and expire after an hour

/** Supabase returns { data, error } instead of throwing; this turns errors into exceptions. */
function unwrap({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

export async function listBooks(supabase) {
  return unwrap(await supabase.from("books").select("*").order("created_at", { ascending: false }));
}

/** @returns {Promise<Record<string, { book_id: string, chapter: number, anchor: number, updated_at: string }>>} keyed by book id */
export async function listProgress(supabase) {
  const rows = unwrap(await supabase.from("progress").select("book_id,chapter,anchor,updated_at"));
  return Object.fromEntries(rows.map((row) => [row.book_id, row]));
}

/**
 * Stores the extracted text (and the cover picture, if there is one), then the database row.
 * Cleans up the files again if saving the row fails.
 * @param {Blob | null} coverImage  a small JPEG, or null for a generated cover
 */
export async function saveBook(supabase, userId, book, coverImage = null) {
  const id = generateUuid();
  const path = `${userId}/${id}.json`;
  const file = new Blob([JSON.stringify(book)], { type: "application/json" });
  unwrap(await supabase.storage.from(BUCKET).upload(path, file));

  const coverPath = coverImage ? await uploadCover(supabase, userId, id, coverImage) : null;
  const row = {
    id,
    title: book.title,
    author: book.author,
    format: book.format,
    chapter_count: book.chapters.length,
    para_count: countParagraphs(book),
    content_path: path,
  };

  try {
    let { error } = await supabase.from("books").insert(coverPath ? { ...row, cover_path: coverPath } : row);
    if (error && coverPath && /cover_path/.test(error.message)) {
      // The database hasn't had 003_covers.sql applied yet: keep the book, skip the cover.
      console.warn("The books table has no cover_path column yet. Run supabase/migrations/003_covers.sql.");
      await supabase.storage.from(BUCKET).remove([coverPath]);
      ({ error } = await supabase.from("books").insert(row));
    }
    if (error) throw new Error(error.message);
  } catch (error) {
    await supabase.storage.from(BUCKET).remove([path, coverPath].filter(Boolean));
    throw error;
  }
  return id;
}

/** Covers get a fresh name each time, so replacing one never needs permission to overwrite a file. */
async function uploadCover(supabase, userId, bookId, coverImage) {
  const path = `${userId}/${bookId}-${Date.now()}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, coverImage, { contentType: "image/jpeg" });
  if (error) {
    console.warn("Couldn’t upload the cover:", error.message);
    return null;
  }
  return path;
}

/** @returns {Promise<Record<string, string>>} bookId -> temporary picture address, for books that have a cover */
export async function fetchCoverUrls(supabase, books) {
  const withCovers = books.filter((book) => book.cover_path);
  if (withCovers.length === 0) return {};

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(withCovers.map((book) => book.cover_path), SIGNED_URL_SECONDS);
  if (error) {
    console.warn("Couldn’t load covers:", error.message);
    return {};
  }
  const urlByPath = Object.fromEntries(data.filter((entry) => entry.signedUrl).map((entry) => [entry.path, entry.signedUrl]));
  return Object.fromEntries(withCovers.filter((book) => urlByPath[book.cover_path]).map((book) => [book.id, urlByPath[book.cover_path]]));
}

/** Puts a new cover on an existing book and removes the old picture. */
export async function replaceCover(supabase, userId, bookRow, coverImage) {
  const path = await uploadCover(supabase, userId, bookRow.id, coverImage);
  if (!path) throw new Error("Couldn’t upload the cover picture.");

  const { error } = await supabase.from("books").update({ cover_path: path }).eq("id", bookRow.id);
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    throw new Error(/cover_path/.test(error.message) ? "Covers aren’t set up yet: run 003_covers.sql in Supabase." : error.message);
  }
  if (bookRow.cover_path) await supabase.storage.from(BUCKET).remove([bookRow.cover_path]);
  return path;
}

export async function deleteBook(supabase, bookRow) {
  // Delete the DB row first so a failed delete never leaves a live book pointing at deleted files.
  unwrap(await supabase.from("books").delete().eq("id", bookRow.id));
  const paths = [bookRow.content_path, bookRow.cover_path].filter(Boolean);
  if (paths.length === 0) return;
  const { error } = await supabase.storage.from(BUCKET).remove(paths);
  if (error) console.warn("Couldn’t clean up book files from storage:", error.message);
}

/** @returns the book's database row, or null if it doesn't exist (or isn't yours) */
export async function fetchBookRow(supabase, bookId) {
  return unwrap(await supabase.from("books").select("*").eq("id", bookId).maybeSingle());
}

export async function downloadBookContent(supabase, bookRow) {
  const blob = unwrap(await supabase.storage.from(BUCKET).download(bookRow.content_path));
  return JSON.parse(await blob.text());
}

/** @returns {Promise<{ chapter: number, anchor: number, updated_at: string } | null>} */
export async function fetchProgress(supabase, bookId) {
  return unwrap(await supabase.from("progress").select("chapter,anchor,updated_at").eq("book_id", bookId).maybeSingle());
}

export async function saveProgress(supabase, { userId, bookId, chapter, anchor, updatedAt = new Date().toISOString() }) {
  unwrap(
    await supabase.from("progress").upsert({
      user_id: userId,
      book_id: bookId,
      chapter,
      anchor,
      updated_at: updatedAt,
    }),
  );
}
