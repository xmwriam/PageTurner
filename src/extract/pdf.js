/** PDF -> Book. Reads positioned text with pdf.js, then rebuilds chapters and paragraphs from it. */
import { ExtractionError } from "./errors.js";
import { readPdfPages, countCharacters } from "./pdf-pages.js";
import { buildChapters } from "./pdf-layout.js";

/** Scanned books contain pictures of text, not text. Fewer characters per page than this = scanned. */
const MIN_CHARACTERS_PER_PAGE = 80;

/** Metadata often holds placeholders like "(anonymous)"; treat those as missing. */
const usable = (value) => {
  const text = (value ?? "").trim();
  return /^\(?(anonymous|untitled|unknown)\)?$/i.test(text) ? "" : text;
};

/**
 * @param {ArrayBuffer} buffer
 * @param {{
 *   pdfjs: object, fallbackTitle: string,
 *   onProgress?: (message: string) => void,
 *   renderCover?: (pdfDoc: object) => Promise<Blob | null>
 * }} options
 *   `pdfjs` is passed in (rather than imported here) so tests can use the Node build of pdf.js.
 *   `renderCover` needs a real browser (canvas), so only the app supplies it.
 * @returns {Promise<{ book: object, coverImage: Blob | null }>}
 */
export async function extractPdf(buffer, { pdfjs, fallbackTitle, onProgress = () => {}, renderCover }) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer), useSystemFonts: true, verbosity: 0 }).promise;
  try {
    const meta = await doc.getMetadata().catch(() => null);
    const pages = await readPdfPages(doc, onProgress);
    if (!doc.numPages || countCharacters(pages) / doc.numPages < MIN_CHARACTERS_PER_PAGE) {
      throw new ExtractionError("This PDF has almost no extractable text (probably scanned). Not supported yet.");
    }

    onProgress("Cleaning up text…");
    const book = {
      title: usable(meta?.info?.Title) || fallbackTitle,
      author: usable(meta?.info?.Author) || "Unknown",
      format: "pdf",
      chapters: buildChapters(pages),
    };

    // A cover is a bonus: if rendering fails, the book is still added (with a generated cover).
    const coverImage = renderCover ? await renderCover(doc).catch(() => null) : null;
    return { book, coverImage };
  } finally {
    await doc.destroy?.().catch(() => {});
  }
}
