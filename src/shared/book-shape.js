/**
 * The format every book is converted into, whatever file it came from.
 *
 * @typedef {{ title: string, paragraphs: string[] }} Chapter
 * @typedef {{ title: string, author: string, format: "epub" | "pdf", chapters: Chapter[] }} Book
 */

/** Cheap check that an unknown value (e.g. parsed JSON) is usable as a Book. */
export function isBook(value) {
  return (
    Boolean(value) &&
    typeof value === "object" &&
    Array.isArray(value.chapters) &&
    value.chapters.length > 0 &&
    value.chapters.every(
      (chapter) =>
        Boolean(chapter) &&
        typeof chapter === "object" &&
        Array.isArray(chapter.paragraphs) &&
        chapter.paragraphs.every((paragraph) => typeof paragraph === "string"),
    )
  );
}

export const countParagraphs = (book) =>
  book.chapters.reduce((total, chapter) => total + chapter.paragraphs.length, 0);
