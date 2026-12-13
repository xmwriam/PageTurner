/**
 * Decides where one page ends and the next begins.
 *
 * This file knows nothing about the browser: it just asks `fits(from, to)` whether paragraphs
 * from..to-1 fit on one page. In the app, `fits` measures real text on screen (see page-view.js);
 * in tests, it is a simple fake.
 *
 * @param {number} paragraphCount
 * @param {(from: number, to: number) => boolean} fits
 * @returns {number[]} the index of the first paragraph of every page, e.g. [0, 7, 15]
 */
export function splitIntoPages(paragraphCount, fits) {
  const pageStarts = [];
  let start = 0;
  for (let i = 0; i < paragraphCount; i++) {
    // A page always keeps at least one paragraph, even one too tall to fit (the page then scrolls).
    if (i > start && !fits(start, i + 1)) {
      pageStarts.push(start);
      start = i;
    }
  }
  pageStarts.push(start);
  return pageStarts;
}
