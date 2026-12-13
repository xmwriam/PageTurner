/**
 * Uses the first page of a PDF as its cover, but only when that page looks like a cover
 * (artwork) rather than a plain page of text. Needs a real browser (canvas).
 */
import { canvasToJpeg } from "../lib/image.js";

const RENDER_WIDTH = 500;
const SAMPLE_STEP = 6; // look at every 6th pixel: plenty, and fast
const PAPER_BRIGHTNESS = 225; // brighter than this counts as blank paper
const MIN_COVERED_SHARE = 0.3; // a text page is ~10% ink; real cover artwork is far more

/**
 * Share of sampled pixels that are not blank paper.
 * @param {Uint8ClampedArray} rgba  pixel data from canvas getImageData
 */
export function coveredShare(rgba, width, height) {
  let sampled = 0;
  let covered = 0;
  for (let y = 0; y < height; y += SAMPLE_STEP) {
    for (let x = 0; x < width; x += SAMPLE_STEP) {
      const i = (y * width + x) * 4;
      const brightness = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
      sampled++;
      if (brightness < PAPER_BRIGHTNESS) covered++;
    }
  }
  return sampled ? covered / sampled : 0;
}

export const looksLikeCover = (rgba, width, height) => coveredShare(rgba, width, height) >= MIN_COVERED_SHARE;

/** @returns {Promise<Blob | null>} the first page as an image, or null if it isn't cover-like */
export async function renderPdfCover(pdfDoc) {
  const page = await pdfDoc.getPage(1);
  const naturalWidth = page.getViewport({ scale: 1 }).width;
  const viewport = page.getViewport({ scale: RENDER_WIDTH / naturalWidth });

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  await page.render({ canvasContext: context, canvas, viewport }).promise;

  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  return looksLikeCover(data, canvas.width, canvas.height) ? canvasToJpeg(canvas, 0.92) : null;
}
