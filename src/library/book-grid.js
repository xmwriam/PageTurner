/** The shelf of book covers, with a two-step (click twice) delete. */
import { escapeHtml } from "../lib/dom.js";

const CONFIRM_WINDOW_MS = 3000; // "Sure?" goes back to "Delete" after this long

/** Same title -> same colour, so every book keeps its own cover. */
export function coverHue(title) {
  return [...title].reduce((hue, character) => (hue * 31 + character.charCodeAt(0)) % 360, 7);
}

function cardHtml(book, progress, isArmedForDelete) {
  const hue = coverHue(book.title);
  const where = progress ? `Chapter ${progress.chapter + 1} of ${book.chapter_count}` : "Not started";
  const gradient = `linear-gradient(160deg, hsl(${hue}, 42%, 38%), hsl(${(hue + 40) % 360}, 45%, 26%))`;
  return `
    <div class="book-card" data-id="${escapeHtml(book.id)}">
      <div class="cover" data-action="open" style="background:${gradient}">
        <b>${escapeHtml(book.title)}</b>
        <span>${escapeHtml(book.author ?? "")}</span>
      </div>
      <div class="meta">${escapeHtml(book.format.toUpperCase())} · ${escapeHtml(where)}</div>
      <div class="row">
        <button data-action="open" type="button">Read</button>
        <button data-action="delete" type="button">${isArmedForDelete ? "Sure?" : "Delete"}</button>
      </div>
    </div>`;
}

/**
 * @param {HTMLElement} container
 * @param {{ onOpen: (bookId: string) => void, onDelete: (book: object) => void }} handlers
 */
export function createBookGrid(container, { onOpen, onDelete }) {
  let books = [];
  let progressByBook = {};
  let armedBookId = null;
  let armTimer = null;

  function draw() {
    container.innerHTML = books.map((book) => cardHtml(book, progressByBook[book.id], armedBookId === book.id)).join("");
  }

  function disarm() {
    clearTimeout(armTimer);
    armedBookId = null;
  }

  container.addEventListener("click", (event) => {
    const control = event.target.closest("[data-action]");
    if (!control) return;
    const bookId = control.closest(".book-card").dataset.id;

    if (control.dataset.action === "open") return onOpen(bookId);

    if (armedBookId !== bookId) {
      // first click: ask "Sure?" and cancel automatically if nothing follows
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
    onDelete(books.find((book) => book.id === bookId));
  });

  return {
    render(newBooks, newProgressByBook) {
      books = newBooks;
      progressByBook = newProgressByBook;
      draw();
    },
  };
}
