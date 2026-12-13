/**
 * The one function the rest of the app uses to turn an uploaded file into a Book.
 *
 *   const book = await extractBook(file, { onProgress: console.log });
 */
import { ExtractionError } from "./errors.js";
import { extractEpub } from "./epub.js";
import { extractPdf } from "./pdf.js";
import { countParagraphs } from "../shared/book-shape.js";

export { ExtractionError };

/**
 * @param {File} file
 * @param {{ onProgress?: (message: string) => void, pdfjs?: object }} [options]
 *   `pdfjs` is only for tests; in the browser it is loaded on demand (so EPUB readers never download it).
 * @returns {Promise<import("../shared/book-shape.js").Book>}
 */
export async function extractBook(file, { onProgress = () => {}, pdfjs } = {}) {
  const extension = /\.([^.]+)$/.exec(file.name)?.[1].toLowerCase();
  const baseName = file.name.replace(/\.[^.]+$/, "");
  const buffer = await file.arrayBuffer();

  let book;
  if (extension === "epub") {
    book = await extractEpub(buffer, onProgress);
  } else if (extension === "pdf") {
    const pdfLibrary = pdfjs ?? (await import("./pdfjs-browser.js")).default;
    book = await extractPdf(buffer, { pdfjs: pdfLibrary, fallbackTitle: baseName, onProgress });
  } else {
    throw new ExtractionError("Only .epub and .pdf files are supported.");
  }

  if (countParagraphs(book) === 0) throw new ExtractionError("No readable text found in this file.");
  return book;
}
