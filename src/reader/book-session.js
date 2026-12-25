/**
 * Where the reader is inside a book, and how to move around.
 * No DOM here: the session only keeps numbers (chapter, page) and asks `paginate` how a chapter
 * is split into pages. That keeps it easy to test and easy to reason about.
 *
 * Reading position is stored as (chapter, anchor), where anchor is the index of the first
 * paragraph on the page. Unlike a page number, it stays valid when the font size changes.
 */
import { countParagraphs } from "../shared/book-shape.js";

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** Index of the last page that starts at or before the anchor paragraph. */
function pageContaining(pageStarts, anchor) {
  let found = 0;
  pageStarts.forEach((start, index) => {
    if (start <= anchor) found = index;
  });
  return found;
}

export class BookSession {
  #book;
  #paginate;
  #chapterIndex;
  #pageStarts = [0];
  #pageIndex = 0;
  #anchor;

  /**
   * @param {import("../shared/book-shape.js").Book} book
   * @param {(chapter: object) => number[]} paginate  returns the first-paragraph index of each page
   * @param {{ chapter: number, anchor: number } | null} saved  where the person stopped last time
   */
  constructor(book, paginate, saved = null) {
    this.#book = book;
    this.#paginate = paginate;
    this.#chapterIndex = clamp(saved?.chapter ?? 0, 0, book.chapters.length - 1);
    this.#anchor = saved?.anchor ?? 0;
    this.repaginate();
  }

  get bookTitle() {
    return this.#book.title;
  }
  get chapterIndex() {
    return this.#chapterIndex;
  }
  get chapter() {
    return this.#book.chapters[this.#chapterIndex];
  }
  get pageIndex() {
    return this.#pageIndex;
  }
  get pageCount() {
    return this.#pageStarts.length;
  }

  /** The paragraphs on the current page are chapter.paragraphs.slice(from, to). */
  get pageRange() {
    const from = this.#pageStarts[this.#pageIndex];
    const to = this.#pageStarts[this.#pageIndex + 1] ?? this.chapter.paragraphs.length;
    return { from, to };
  }

  get position() {
    return { chapter: this.#chapterIndex, anchor: this.#anchor };
  }

  get isAtStart() {
    return this.#chapterIndex === 0 && this.#pageIndex === 0;
  }

  get isAtEnd() {
    return this.#chapterIndex === this.#book.chapters.length - 1 && this.#pageIndex === this.pageCount - 1;
  }

  /** How far through the whole book, 0-100. */
  get percent() {
    const total = countParagraphs(this.#book);
    if (total === 0) return 0;
    const before = this.#book.chapters
      .slice(0, this.#chapterIndex)
      .reduce((sum, chapter) => sum + chapter.paragraphs.length, 0);
    return Math.min(100, Math.round(((before + this.pageRange.from) / total) * 100));
  }

  /** Call after the page size changes (zoom, window resize): keeps you on the same passage. */
  repaginate() {
    this.#pageStarts = this.#paginate(this.chapter);
    this.#goToPage(pageContaining(this.#pageStarts, this.#anchor));
  }

  /** @returns {boolean} whether the position changed (false at the very end of the book) */
  next() {
    if (this.#pageIndex < this.pageCount - 1) {
      this.#goToPage(this.#pageIndex + 1);
      return true;
    }
    return this.goToChapter(this.#chapterIndex + 1);
  }

  /** @returns {boolean} whether the position changed (false at the very start of the book) */
  prev() {
    if (this.#pageIndex > 0) {
      this.#goToPage(this.#pageIndex - 1);
      return true;
    }
    return this.goToChapter(this.#chapterIndex - 1, { atEnd: true });
  }

  /** @returns {boolean} false if there is no such chapter */
  goToChapter(index, { atEnd = false } = {}) {
    if (index < 0 || index >= this.#book.chapters.length) return false;
    this.#chapterIndex = index;
    this.#pageStarts = this.#paginate(this.chapter);
    this.#goToPage(atEnd ? this.#pageStarts.length - 1 : 0);
    return true;
  }

  #goToPage(index) {
    this.#pageIndex = index;
    this.#anchor = this.#pageStarts[index];
  }
}
