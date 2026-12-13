/** PDF -> Book. Reads positioned text with pdf.js, then rebuilds chapters and paragraphs from it. */
import { ExtractionError } from "./errors.js";
import { readPdfPages, countCharacters } from "./pdf-pages.js";
import { buildChapters } from "./pdf-layout.js";

/** Scanned books contain pictures of text, not text. Fewer characters per page than this = scanned. */
const MIN_CHARACTERS_PER_PAGE = 200;

/** Metadata often holds placeholders like "(anonymous)"; treat those as missing. */
const usable = (value) => {
  const text = (value ?? "").trim();
  return /^\(?(anonymous|untitled|unknown)\)?$/i.test(text) ? "" : text;
};

/**
 * @param {ArrayBuffer} buffer
 * @param {{ pdfjs: object, fallbackTitle: string, onProgress?: (message: string) => void }} options
 *   `pdfjs` is passed in (rather than imported here) so tests can use the Node build of pdf.js.
 */
export async function extractPdf(buffer, { pdfjs, fallbackTitle, onProgress = () => {} }) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer), useSystemFonts: true, verbosity: 0 }).promise;
  const meta = await doc.getMetadata().catch(() => null);

  const pages = await readPdfPages(doc, onProgress);
  if (countCharacters(pages) / doc.numPages < MIN_CHARACTERS_PER_PAGE) {
    throw new ExtractionError("This PDF has almost no extractable text (probably scanned). Not supported yet.");
  }

  onProgress("Cleaning up text…");
  return {
    title: usable(meta?.info?.Title) || fallbackTitle,
    author: usable(meta?.info?.Author) || "Unknown",
    format: "pdf",
    chapters: buildChapters(pages),
  };
}
