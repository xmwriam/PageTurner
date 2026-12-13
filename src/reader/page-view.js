/**
 * Everything that draws the reading screen: the page of text, the chapter list and the footer.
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
    while (measuredTo < to) measureEl.append(paragraphElement(chapter.paragraphs[measuredTo++]));
    return measureEl.scrollHeight <= pageEl.clientHeight;
  };
}

export function createPageView({ pageEl, measureEl, chapterSelectEl, whereEl, percentEl, fillEl }) {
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

    setChapters(chapters) {
      chapterSelectEl.replaceChildren(...chapters.map((chapter, index) => new Option(chapter.title, String(index))));
    },

    renderStatus({ chapterIndex, where, percent }) {
      chapterSelectEl.value = String(chapterIndex);
      whereEl.textContent = where;
      percentEl.textContent = `${percent}%`;
      fillEl.style.width = `${percent}%`;
    },
  };
}
