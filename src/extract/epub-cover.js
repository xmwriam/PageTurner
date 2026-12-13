/** Finds the cover image an EPUB lists in its package file (.opf). Handles EPUB 3, EPUB 2, and a guess. */

const imageItems = (opf) =>
  [...opf.getElementsByTagNameNS("*", "item")]
    .map((element) => ({
      id: element.getAttribute("id") ?? "",
      href: element.getAttribute("href") ?? "",
      type: element.getAttribute("media-type") ?? "",
      properties: (element.getAttribute("properties") ?? "").split(/\s+/),
    }))
    .filter((item) => item.type.startsWith("image/") && item.href);

/** @returns {{ href: string, type: string } | null} */
export function findCoverItem(opf) {
  const images = imageItems(opf);

  // EPUB 3: <item properties="cover-image" ... />
  const flagged = images.find((item) => item.properties.includes("cover-image"));
  if (flagged) return flagged;

  // EPUB 2: <meta name="cover" content="the-item-id" />
  const meta = [...opf.getElementsByTagNameNS("*", "meta")].find((element) => element.getAttribute("name") === "cover");
  const referenced = meta && images.find((item) => item.id === meta.getAttribute("content"));
  if (referenced) return referenced;

  // Last resort: an image whose id or file name says "cover"
  return images.find((item) => /cover/i.test(`${item.id} ${item.href}`)) ?? null;
}
