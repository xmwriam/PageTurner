/**
 * Everything that draws the reading screen: the sheet of text, the chapter list and the page footer.
 * It also measures text on screen, which is how the paginator learns what fits on a page.
 */
import { splitIntoPages } from "./paginator.js";

function paragraphElement(text) {
  const element = document.createElement("p");
  element.textContent = text; // textContent (not innerHTML): book text is never treated as HTML
  return element;
}

function titleElement(text) {
  const element = document.createElement("h2");
  element.textContent = text;
  return element;
}

/**
 * Builds the `fits(from, to)` function the paginator needs.
 * Paragraphs are added one at a time to a hidden copy of the page ("measureEl"), and we check
 * whether it has grown taller than the real page.
 */
function createFitsOnPage(measureEl, pageEl, chapter) {
  let measuredFrom = -1; // which page the hidden copy currently holds
  let measuredTo = 0;

  function startMeasuring(from) {
    measureEl.replaceChildren();
    if (from === 0) measureEl.append(titleElement(chapter.title)); // the first page also shows the title
    measuredFrom = from;
    measuredTo = from;
  }

  return (from, to) => {
    if (from !== measuredFrom) startMeasuring(from);
    if (measuredTo < to) {
      const fragment = document.createDocumentFragment();
      while (measuredTo < to) fragment.append(paragraphElement(chapter.paragraphs[measuredTo++]));
      measureEl.append(fragment);
    } else {
      while (measuredTo > to) {
        measureEl.lastElementChild?.remove();
        measuredTo--;
      }
    }
    return measureEl.scrollHeight <= pageEl.clientHeight;
  };
}

export function createPageView({ pageEl, measureEl, chapterListEl, runningHeadEl, whereEl, percentEl, fillEl }) {
  return {
    /** @returns {number[]} first-paragraph index of every page of this chapter, at the current size */
    paginate(chapter) {
      measureEl.style.width = `${pageEl.clientWidth}px`;
      return splitIntoPages(chapter.paragraphs.length, createFitsOnPage(measureEl, pageEl, chapter));
    },

    renderPage(chapter, from, to) {
      const nodes = [];
      if (from === 0) nodes.push(titleElement(chapter.title));
      for (let i = from; i < to; i++) nodes.push(paragraphElement(chapter.paragraphs[i]));
      pageEl.replaceChildren(...nodes);
      pageEl.scrollTop = 0;
    },

    /** Shows the book's name above the page and fills the chapter menu. */
    setBook(book) {
      runningHeadEl.textContent = book.title;
      chapterListEl.replaceChildren(
        ...book.chapters.map((chapter, index) => {
          const item = document.createElement("li");
          const button = document.createElement("button");
          button.type = "button";
          button.dataset.index = String(index);
          button.textContent = chapter.title;
          item.append(button);
          return item;
        }),
      );
    },

    renderStatus({ chapterIndex, where, percent }) {
      chapterListEl.querySelectorAll("button").forEach((button) => {
        button.setAttribute("aria-current", button.dataset.index === String(chapterIndex) ? "true" : "false");
      });
      whereEl.textContent = where;
      percentEl.textContent = `${percent}%`;
      fillEl.style.width = `${percent}%`;
    },
  };
}
