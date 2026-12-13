/**
 * Step 2 of PDF extraction: from positioned lines to chapters and paragraphs.
 * This file is pure logic (no PDF library, no browser), which makes it easy to test.
 * The rules are heuristics tuned for novels: single column, running text.
 */
import { normalizeSpace } from "./text.js";

// ---- tuning knobs ---------------------------------------------------------------------------
const HEADER_MIN_PAGES = 3; // a header must repeat on at least this many pages...
const HEADER_SHARE = 0.3; // ...or on this share of all pages, whichever is larger
const HEADING_SIZE_RATIO = 1.25; // text 25% bigger than body text is a heading
const PARAGRAPH_GAP_RATIO = 1.4; // a gap 40% bigger than the usual line gap starts a paragraph
const INDENT_IN_FONT_SIZES = 0.8; // an indented line starts a paragraph
const SHORT_LINE_SHARE = 0.75; // a sentence ending on a short line ends the paragraph

const CHAPTER_WORD = /^(chapter|part|book|prologue|epilogue|interlude)\b/i;
const PAGE_NUMBER = /^[\divxlc\-–— ]{1,8}$/i;
const SENTENCE_END = /[.!?"”’')\]]$/;

/** @param {import("./pdf-pages.js").PdfLine[][]} pages */
export function buildChapters(pages) {
  const cleaned = removeRunningHeaders(pages);
  if (cleaned.every((lines) => lines.length === 0)) return [];
  return groupIntoChapters(cleaned, measureLayout(cleaned));
}

// ---- 1. running headers and page numbers -----------------------------------------------------

const edgeLines = (lines) => [...lines.slice(0, 2), ...lines.slice(-2)];
/** "Page 12" and "Page 13" look the same once digits are masked. */
const shapeOf = (text) => text.toLowerCase().replace(/\d+/g, "#");

/** Drops lines at the top/bottom of pages that repeat across the book, plus bare page numbers. */
export function removeRunningHeaders(pages) {
  const pagesWithShape = new Map();
  for (const lines of pages) {
    for (const shape of new Set(edgeLines(lines).map((line) => shapeOf(line.text)))) {
      pagesWithShape.set(shape, (pagesWithShape.get(shape) ?? 0) + 1);
    }
  }
  const threshold = Math.max(HEADER_MIN_PAGES, pages.length * HEADER_SHARE);

  return pages.map((lines) => {
    const edges = new Set(edgeLines(lines));
    const isNoise = (line) =>
      edges.has(line) && (PAGE_NUMBER.test(line.text) || pagesWithShape.get(shapeOf(line.text)) >= threshold);
    return lines.filter((line) => !isNoise(line));
  });
}

// ---- 2. page geometry ------------------------------------------------------------------------

const bump = (counter, key, amount) => counter.set(key, (counter.get(key) ?? 0) + amount);
const mostCommon = (counter) => [...counter.entries()].sort((a, b) => b[1] - a[1])[0][0];

/** Finds the body font size, the usual left margin and the width of a full line. */
function measureLayout(pages) {
  const charactersBySize = new Map();
  const linesByLeftEdge = new Map();
  let rightmost = 0;

  for (const line of pages.flat()) {
    bump(charactersBySize, Math.round(line.size * 2) / 2, line.text.length);
    bump(linesByLeftEdge, Math.round(line.x), 1);
    rightmost = Math.max(rightmost, line.x2);
  }
  const leftMargin = mostCommon(linesByLeftEdge);
  return { bodySize: mostCommon(charactersBySize), leftMargin, lineWidth: rightmost - leftMargin };
}

// ---- 3. lines -> chapters -> paragraphs -------------------------------------------------------

function groupIntoChapters(pages, layout) {
  const builder = new ChapterBuilder();

  for (const lines of pages) {
    const usualGap = medianLineGap(lines, layout.bodySize);
    lines.forEach((line, index) => {
      if (isHeading(line, layout.bodySize)) {
        builder.addHeading(line.text);
        return;
      }
      const gap = index > 0 ? Math.abs(lines[index - 1].y - line.y) : 0; // 0 at the top of a page
      builder.addBodyLine(line, (previous) => startsNewParagraph({ line, previous, gap, usualGap, layout }));
    });
  }
  return builder.finish();
}

function medianLineGap(lines, bodySize) {
  const gaps = lines
    .slice(1)
    .map((line, index) => Math.abs(lines[index].y - line.y))
    .sort((a, b) => a - b);
  return gaps.length ? gaps[Math.floor(gaps.length / 2)] : bodySize * 1.3;
}

function isHeading(line, bodySize) {
  const isBig = line.size > bodySize * HEADING_SIZE_RATIO;
  const looksLikeChapterWord = CHAPTER_WORD.test(line.text) && line.text.length < 60 && line.size >= bodySize;
  return (isBig && line.text.length < 80) || looksLikeChapterWord;
}

function startsNewParagraph({ line, previous, gap, usualGap, layout }) {
  const isIndented = line.x - layout.leftMargin > layout.bodySize * INDENT_IN_FONT_SIZES;
  const previousWasShort = previous.x2 - layout.leftMargin < layout.lineWidth * SHORT_LINE_SHARE;
  const previousEndedSentence = SENTENCE_END.test(previous.text);
  return gap > usualGap * PARAGRAPH_GAP_RATIO || isIndented || (previousEndedSentence && previousWasShort);
}

/** Re-joins a line break; "tor-" + "rents" becomes "torrents", otherwise a space is inserted. */
function joinLines(text, next) {
  return /[a-z]-$/.test(text) && /^[a-z]/.test(next) ? text.slice(0, -1) + next : `${text} ${next}`;
}

/** Collects lines into paragraphs and paragraphs into chapters, one line at a time. */
class ChapterBuilder {
  #chapters = [];
  #current = { title: null, paragraphs: [] };
  #paragraph = null; // { text, last } while a paragraph is being built
  #headingOpen = false; // true right after a heading line (headings can wrap over two lines)

  addHeading(text) {
    const startsEmpty = this.#current.paragraphs.length === 0 && !this.#paragraph;
    if (this.#headingOpen && startsEmpty) {
      this.#current.title = normalizeSpace(`${this.#current.title} ${text}`);
    } else {
      this.#startChapter(text);
      this.#headingOpen = true;
    }
  }

  /** `startsNewParagraph(previousLine)` decides whether this line begins a new paragraph. */
  addBodyLine(line, startsNewParagraph) {
    this.#headingOpen = false;
    if (!this.#paragraph) {
      this.#paragraph = { text: line.text, last: line };
    } else if (startsNewParagraph(this.#paragraph.last)) {
      this.#flushParagraph();
      this.#paragraph = { text: line.text, last: line };
    } else {
      this.#paragraph.text = joinLines(this.#paragraph.text, line.text);
      this.#paragraph.last = line;
    }
  }

  finish() {
    this.#flushParagraph();
    this.#saveCurrentChapter();
    this.#chapters.forEach((chapter, index) => {
      chapter.title ||= this.#chapters.length === 1 ? "Full text" : `Section ${index + 1}`;
    });
    return this.#chapters;
  }

  #startChapter(title) {
    this.#flushParagraph();
    this.#saveCurrentChapter();
    this.#current = { title, paragraphs: [] };
  }

  #flushParagraph() {
    if (this.#paragraph?.text) this.#current.paragraphs.push(this.#paragraph.text);
    this.#paragraph = null;
  }

  #saveCurrentChapter() {
    if (this.#current.paragraphs.length || this.#current.title) this.#chapters.push(this.#current);
  }
}
