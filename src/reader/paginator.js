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
  if (paragraphCount <= 0) return [0];
  const pageStarts = [];
  let start = 0;

  while (start < paragraphCount) {
    pageStarts.push(start);
    // A page always keeps at least one paragraph, even one too tall to fit (the page then scrolls).
    let low = start + 1;
    if (low >= paragraphCount) break;

    // Exponential search finds an upper bound quickly, then binary search narrows to the exact cut.
    let step = 1;
    let high = Math.min(paragraphCount, low + step);
    while (fits(start, high)) {
      low = high;
      if (low >= paragraphCount) break;
      step *= 2;
      high = Math.min(paragraphCount, low + step);
    }

    while (low + 1 < high) {
      const mid = (low + high) >> 1;
      if (fits(start, mid)) low = mid;
      else high = mid;
    }
    start = low;
  }

  return pageStarts;
}
