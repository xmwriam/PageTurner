/** The bookshelf: covers standing on wooden shelves, with a two-step (click twice) delete. */
import { escapeHtml } from "../lib/dom.js";
import { coverGradient } from "./cover-style.js";

const CONFIRM_WINDOW_MS = 3000; // "Sure?" goes back to "Delete" after this long

function cardHtml(book, progress, coverUrl, isArmedForDelete, isCachedOffline) {
  const title = escapeHtml(book.title);
  const author = escapeHtml(book.author ?? "");
  const totalChapters = Math.max(0, Number(book.chapter_count) || 0);
  const hasProgress = Boolean(progress) && totalChapters > 0;
  const chapterIndex = hasProgress ? Math.min(Math.max(0, progress.chapter ?? 0), totalChapters - 1) : 0;
  const chapterNumber = hasProgress ? chapterIndex + 1 : 0;
  const where = hasProgress ? `Chapter ${chapterNumber} of ${totalChapters}` : "Not started";
  const inChapterFraction = hasProgress && (progress.anchor ?? 0) > 0 ? 0.5 : 0;
  const readShare = hasProgress ? Math.min(100, Math.round(((chapterIndex + inChapterFraction) / totalChapters) * 100)) : 0;
  const format = (book.format ?? "").toUpperCase();
  const metaText = format ? `${format} · ${where}` : where;

  return `
    <div class="book-card" data-id="${escapeHtml(book.id)}">
      <div class="cover" data-action="open" role="button" tabindex="0" aria-label="Read ${title}" style="background:${coverGradient(book.title)}">
        <b>${title}</b>
        <span>${author}</span>
        ${coverUrl ? `<img class="cover-img" src="${escapeHtml(coverUrl)}" alt="" loading="lazy" />` : ""}
      </div>
      <div class="shelf" aria-hidden="true"></div>
      <div class="caption"><strong>${title}</strong><small>${author}</small></div>
      <div class="meta">${escapeHtml(metaText)}${isCachedOffline ? ' <span class="offline-badge" title="Saved on this device for offline reading">Offline</span>' : ""}</div>
      <div class="read-bar" ${hasProgress ? "" : "hidden"}><i style="width:${readShare}%"></i></div>
      <div class="row">
        <button data-action="open" type="button" class="primary">Read</button>
        <button data-action="cover" type="button" title="Choose a cover picture">Cover</button>
        <button data-action="delete" type="button">${isArmedForDelete ? "Sure?" : "Delete"}</button>
      </div>
    </div>`;
}

/**
 * @param {HTMLElement} container
 * @param {{ onOpen: (bookId: string) => void, onDelete: (book: object) => void, onChangeCover: (book: object) => void }} handlers
 */
export function createBookGrid(container, { onOpen, onDelete, onChangeCover }) {
  let books = [];
  let progressByBook = {};
  let coverUrls = {};
  let cachedBookIds = new Set();
  let armedBookId = null;
  let armTimer = null;

  function draw() {
    container.innerHTML = books
      .map((book) =>
        cardHtml(book, progressByBook[book.id], coverUrls[book.id], armedBookId === book.id, cachedBookIds.has(book.id)),
      )
      .join("");
  }

  function disarm() {
    clearTimeout(armTimer);
    armedBookId = null;
  }

  function handleAction(control) {
    const bookId = control.closest(".book-card")?.dataset.id;
    const book = books.find((candidate) => candidate.id === bookId);
    if (!book) return;

    if (control.dataset.action === "open") return onOpen(bookId);
    if (control.dataset.action === "cover") return onChangeCover(book);

    if (armedBookId !== bookId) {
      // first click on Delete: ask "Sure?" and cancel automatically if nothing follows
      disarm();
      armedBookId = bookId;
      armTimer = setTimeout(() => {
        armedBookId = null;
        draw();
      }, CONFIRM_WINDOW_MS);
      draw();
      return;
    }
    disarm(); // second click: really delete
    onDelete(book);
  }

  container.addEventListener("click", (event) => {
    const control = event.target.closest("[data-action]");
    if (control) handleAction(control);
  });

  // The cover is a button for keyboard users too.
  container.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const control = event.target.closest(".cover[data-action]");
    if (!control) return;
    event.preventDefault();
    handleAction(control);
  });

  // A cover picture that fails to load (e.g. an expired link) disappears, revealing the generated cover.
  // ("error" events don't bubble, so listen during the capture phase.)
  container.addEventListener("error", (event) => event.target.tagName === "IMG" && event.target.remove(), true);

  return {
    render(newBooks, newProgressByBook, newCoverUrls = {}, newCachedBookIds = new Set()) {
      books = newBooks;
      progressByBook = newProgressByBook;
      coverUrls = newCoverUrls;
      cachedBookIds = newCachedBookIds;
      draw();
    },
  };
}
