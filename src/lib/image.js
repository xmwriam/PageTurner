/** Turning pictures into small JPEG covers. Needs a real browser (canvas), so it isn't unit-tested. */

const COVER_MAX_WIDTH = 400; // shelf covers are shown small; this keeps files around 30-60 KB
const COVER_MAX_HEIGHT = 800;
const COVER_QUALITY = 0.82;

export function canvasToJpeg(canvas, quality = COVER_QUALITY) {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

/**
 * Shrinks any picture the browser can read to a cover-sized JPEG.
 * @param {Blob} imageBlob
 * @returns {Promise<Blob | null>} null if the picture couldn't be read (the book just gets a generated cover)
 */
export async function toCoverJpeg(imageBlob) {
  let bitmap = null;
  try {
    bitmap = await createImageBitmap(imageBlob);
    const scale = Math.min(1, COVER_MAX_WIDTH / bitmap.width, COVER_MAX_HEIGHT / bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));

    const context = canvas.getContext("2d");
    if (!context) return null;
    context.fillStyle = "#fff"; // JPEG has no transparency; avoid black backgrounds
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await canvasToJpeg(canvas);
  } catch {
    return null;
  } finally {
    bitmap?.close?.();
  }
}
