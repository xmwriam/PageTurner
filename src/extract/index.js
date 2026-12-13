/**
 * Turns an uploaded file into a Book (and its cover picture, when there is one).
 *
 *   const { book, coverImage } = await extractBookAndCover(file, { onProgress: console.log });
 */
import { ExtractionError } from "./errors.js";
import { extractEpub } from "./epub.js";
import { extractPdf } from "./pdf.js";
import { countParagraphs } from "../shared/book-shape.js";

export { ExtractionError };

/**
 * @param {File} file
 * @param {{ onProgress?: (message: string) => void, pdfjs?: object, renderCover?: Function }} [options]
 *   `pdfjs` and `renderCover` are only for tests; in the browser they are loaded on demand
 *   (so people who only read EPUBs never download pdf.js).
 * @returns {Promise<{ book: import("../shared/book-shape.js").Book, coverImage: Blob | null }>}
 */
export async function extractBookAndCover(file, { onProgress = () => {}, pdfjs, renderCover } = {}) {
  const extension = /\.([^.]+)$/.exec(file.name)?.[1].toLowerCase();
  const baseName = file.name.replace(/\.[^.]+$/, "");
  const buffer = await file.arrayBuffer();

  let result;
  if (extension === "epub") {
    result = await extractEpub(buffer, onProgress);
  } else if (extension === "pdf") {
    const inBrowser = !pdfjs;
    result = await extractPdf(buffer, {
      pdfjs: pdfjs ?? (await import("./pdfjs-browser.js")).default,
      fallbackTitle: baseName,
      onProgress,
      renderCover: renderCover ?? (inBrowser ? (await import("./pdf-cover.js")).renderPdfCover : undefined),
    });
  } else {
    throw new ExtractionError("Only .epub and .pdf files are supported.");
  }

  if (countParagraphs(result.book) === 0) throw new ExtractionError("No readable text found in this file.");
  return result;
}

/** Same as extractBookAndCover, when you only need the text. */
export async function extractBook(file, options) {
  return (await extractBookAndCover(file, options)).book;
}
