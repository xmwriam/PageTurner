/** The "Continue reading" card at the top of the library: the book you opened most recently. */
import { escapeHtml } from "../lib/dom.js";
import { coverGradient } from "./cover-style.js";

/** @returns {{ book: object, progress: object } | null} */
export function pickContinueReading(books, progressByBook) {
  let best = null;
  for (const book of books) {
    const progress = progressByBook[book.id];
    if (!progress?.updated_at) continue;
    if (!best || Date.parse(progress.updated_at) > Date.parse(best.progress.updated_at)) best = { book, progress };
  }
  return best;
}

/** @param {HTMLElement} element  @param {{ book: object, progress: object } | null} pick */
export function renderContinueCard(element, pick, coverUrl) {
  element.hidden = !pick;
  if (!pick) return;
  const { book, progress } = pick;
  element.innerHTML = `
    <div class="thumb" style="background:${coverGradient(book.title)}">
      ${coverUrl ? `<img src="${escapeHtml(coverUrl)}" alt="" />` : ""}
    </div>
    <div class="info">
      <span class="eyebrow">Continue reading</span>
      <h2>${escapeHtml(book.title)}</h2>
      <p class="muted small">${escapeHtml(book.author ?? "")} · Chapter ${progress.chapter + 1} of ${book.chapter_count}</p>
      <button class="primary" type="button" data-id="${escapeHtml(book.id)}">Continue</button>
    </div>`;
}
