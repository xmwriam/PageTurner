/**
 * The format every book is converted into, whatever file it came from.
 *
 * A paragraph is either a plain string (compact & backward-compatible) or a structured
 * RichParagraph with an allowlisted block kind and inline formatting runs:
 *
 * @typedef {{ text: string, em?: boolean, strong?: boolean, code?: boolean }} InlineRun
 * @typedef {"p" | "quote" | "heading" | "item" | "code"} BlockKind
 * @typedef {{ kind?: BlockKind, runs: InlineRun[] }} RichParagraph
 * @typedef {string | RichParagraph} Paragraph
 * @typedef {{ title: string, paragraphs: Paragraph[] }} Chapter
 * @typedef {{ title: string, author: string, format: "epub" | "pdf", chapters: Chapter[] }} Book
 */

export const BLOCK_KINDS = Object.freeze(["p", "quote", "heading", "item", "code"]);
const VALID_BLOCK_KINDS = new Set(BLOCK_KINDS);

export function isInlineRun(value) {
  return (
    Boolean(value) &&
    typeof value === "object" &&
    typeof value.text === "string" &&
    (value.em === undefined || typeof value.em === "boolean") &&
    (value.strong === undefined || typeof value.strong === "boolean") &&
    (value.code === undefined || typeof value.code === "boolean")
  );
}

export function isParagraph(value) {
  if (typeof value === "string") return true;
  return (
    Boolean(value) &&
    typeof value === "object" &&
    Array.isArray(value.runs) &&
    value.runs.length > 0 &&
    value.runs.every(isInlineRun) &&
    (value.kind === undefined || VALID_BLOCK_KINDS.has(value.kind))
  );
}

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
        chapter.paragraphs.every(isParagraph),
    )
  );
}

/** Extracts plain text from either a string paragraph or a structured RichParagraph. */
export function paragraphPlainText(paragraph) {
  if (typeof paragraph === "string") return paragraph;
  if (!paragraph || !Array.isArray(paragraph.runs)) return "";
  return paragraph.runs.map((run) => run.text).join("");
}

/**
 * Normalizes raw inline runs into a compact, safe Paragraph (or null if empty).
 * Collapses whitespace across run boundaries, merges identically styled neighbours,
 * and returns a plain string when there is no special block kind or inline styling.
 *
 * @param {BlockKind} kind
 * @param {InlineRun[]} rawRuns
 * @returns {Paragraph | null}
 */
export function normalizeParagraph(kind, rawRuns) {
  const safeKind = VALID_BLOCK_KINDS.has(kind) ? kind : "p";
  const preserveNewlines = safeKind === "code";
  const runs = [];
  let prevEndedWithSpace = true;

  for (const raw of rawRuns) {
    if (!raw || typeof raw.text !== "string") continue;
    let text = preserveNewlines ? raw.text.replace(/\r\n?/g, "\n") : raw.text.replace(/\s+/g, " ");
    if (!preserveNewlines && prevEndedWithSpace && text.startsWith(" ")) text = text.slice(1);
    if (!text) continue;

    if (!preserveNewlines) prevEndedWithSpace = text.endsWith(" ");

    const em = Boolean(raw.em);
    const strong = Boolean(raw.strong);
    const code = Boolean(raw.code);
    const last = runs[runs.length - 1];

    if (last && Boolean(last.em) === em && Boolean(last.strong) === strong && Boolean(last.code) === code) {
      last.text += text;
    } else {
      const next = { text };
      if (em) next.em = true;
      if (strong) next.strong = true;
      if (code) next.code = true;
      runs.push(next);
    }
  }

  // Trim trailing whitespace on the final run.
  while (runs.length > 0) {
    const last = runs[runs.length - 1];
    last.text = preserveNewlines ? last.text.replace(/\s+$/, "") : last.text.replace(/ +$/, "");
    if (last.text) break;
    runs.pop();
  }
  if (preserveNewlines && runs.length > 0) {
    runs[0].text = runs[0].text.replace(/^\n+/, "");
    if (!runs[0].text) runs.shift();
  }

  if (runs.length === 0) return null;
  if (safeKind === "p" && runs.length === 1 && !runs[0].em && !runs[0].strong && !runs[0].code) {
    return runs[0].text;
  }
  return safeKind === "p" ? { runs } : { kind: safeKind, runs };
}

export const countParagraphs = (book) =>
  book.chapters.reduce((total, chapter) => total + chapter.paragraphs.length, 0);
