/**
 * Step 1 of PDF extraction: turn each page into lines of text with their position and font size.
 * (A PDF has no paragraphs, only little pieces of text placed at coordinates.)
 */
import { normalizeSpace, nextTick } from "./text.js";

/**
 * @typedef {object} PdfLine
 * @property {string} text
 * @property {number} x     left edge
 * @property {number} x2    right edge
 * @property {number} y     vertical position (baseline)
 * @property {number} size  font size
 */

const SAME_LINE = 0.5; // pieces whose y differs by less than half a font size share a line
const WORD_GAP = 0.2; // a gap wider than this (in font sizes) means "insert a space"

export async function readPdfPages(pdfDoc, onProgress = () => {}) {
  const pages = [];
  for (let number = 1; number <= pdfDoc.numPages; number++) {
    onProgress(`Reading page ${number} of ${pdfDoc.numPages}`);
    const page = await pdfDoc.getPage(number);
    const { items } = await page.getTextContent();
    pages.push(itemsToLines(items));
    if (number % 10 === 0) await nextTick();
  }
  return pages;
}

/** Groups pdf.js text items into lines. Exported for testing. */
export function itemsToLines(items) {
  const lines = [];
  let current = null;

  for (const item of items) {
    if (!item.str || !item.str.trim()) {
      if (current && item.str) current.text += item.str; // keep meaningful spaces inside a line
      continue;
    }
    const x = item.transform[4];
    const y = item.transform[5];
    const size = Math.abs(item.transform[3]) || item.height || 10;
    const width = item.width || 0;

    if (current && Math.abs(y - current.y) < size * SAME_LINE) {
      const gap = x - current.x2;
      if (gap > size * WORD_GAP && !current.text.endsWith(" ") && !item.str.startsWith(" ")) current.text += " ";
      current.text += item.str;
      current.x2 = x + width;
      current.size = Math.max(current.size, size);
    } else {
      if (current) lines.push(current);
      current = { text: item.str, x, x2: x + width, y, size };
    }
  }
  if (current) lines.push(current);

  return lines
    .map((line) => ({ ...line, text: normalizeSpace(line.text) }))
    .filter((line) => line.text);
}

export const countCharacters = (pages) =>
  pages.reduce((total, lines) => total + lines.reduce((sum, line) => sum + line.text.length, 0), 0);
