/**
 * EPUB -> Book.
 * An EPUB is a zip file: container.xml points to a package file (.opf) that lists the
 * chapters ("spine") in reading order. Each chapter is an HTML document.
 *
 * @returns {Promise<{ book: object, coverImage: Blob | null }>}
 */
import JSZip from "jszip";
import { ExtractionError } from "./errors.js";
import { normalizeSpace, nextTick } from "./text.js";
import { findCoverItem } from "./epub-cover.js";

const HEADING = /^h[1-6]$/i;
const NOISE = "script, style, nav, sup.noteref";
const BLOCK_SELECTOR = "h1, h2, h3, h4, h5, h6, p, blockquote, li, pre";

export async function extractEpub(buffer, onProgress = () => {}) {
  let zip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new ExtractionError("Couldn’t open this EPUB (the file may be damaged or not a valid EPUB).");
  }
  const readText = (path) => readZipText(zip, path);

  const { opf, opfDir } = await readPackageDocument(readText);
  const { title, author } = readMetadata(opf);
  const sections = readSpine(opf);
  const coverImage = await readCoverImage(zip, opf, opfDir);

  const chapters = [];
  for (const [index, section] of sections.entries()) {
    onProgress(`Reading section ${index + 1} of ${sections.length}`);
    const html = await readText(resolveZipPath(opfDir, section.href));
    const chapter = parseChapter(html, chapters.length);
    if (chapter) chapters.push(chapter);
    if (index % 10 === 9) await nextTick();
  }
  return { book: { title, author, format: "epub", chapters }, coverImage };
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function findZipEntry(zip, path) {
  return zip.file(path) ?? zip.file(safeDecode(path));
}

/** The cover picture as a Blob, or null if the book has none (or it can't be read). */
async function readCoverImage(zip, opf, opfDir) {
  const item = findCoverItem(opf);
  if (!item) return null;
  try {
    const file = findZipEntry(zip, resolveZipPath(opfDir, item.href));
    return file ? new Blob([await file.async("uint8array")], { type: item.type }) : null;
  } catch {
    return null; // a missing cover must never stop the book from being added
  }
}

async function readZipText(zip, path) {
  const file = findZipEntry(zip, path);
  if (!file) throw new ExtractionError(`This EPUB is missing an internal file (${path}).`);
  return file.async("string");
}

const parseXml = (text) => new DOMParser().parseFromString(text, "application/xml");
const firstByLocalName = (doc, name) => doc.getElementsByTagNameNS("*", name)[0];

async function readPackageDocument(readText) {
  const container = parseXml(await readText("META-INF/container.xml"));
  const opfPath = firstByLocalName(container, "rootfile")?.getAttribute("full-path");
  if (!opfPath) throw new ExtractionError("This EPUB is missing its package manifest.");
  const opfDir = opfPath.includes("/") ? opfPath.slice(0, opfPath.lastIndexOf("/") + 1) : "";
  return { opf: parseXml(await readText(opfPath)), opfDir };
}

function readMetadata(opf) {
  const textOf = (name) => {
    const element = firstByLocalName(opf, name);
    return element ? normalizeSpace(element.textContent) : "";
  };
  return { title: textOf("title") || "Untitled", author: textOf("creator") || "Unknown" };
}

/** The HTML files of the book, in reading order. */
function readSpine(opf) {
  const manifest = new Map();
  for (const item of opf.getElementsByTagNameNS("*", "item")) {
    manifest.set(item.getAttribute("id"), {
      href: item.getAttribute("href"),
      type: item.getAttribute("media-type") ?? "",
    });
  }
  return [...opf.getElementsByTagNameNS("*", "itemref")]
    .map((ref) => manifest.get(ref.getAttribute("idref")))
    .filter((item) => item && /x?html/.test(item.type));
}

/**
 * Resolves a manifest href relative to the .opf directory without letting `#`, `?`, or literal `%`
 * corrupt the zip entry path. Exported for testing.
 */
export function resolveZipPath(opfDir, href) {
  const withoutFragment = String(href ?? "").split("#")[0];
  const combined = `${opfDir}${safeDecode(withoutFragment)}`;
  const segments = [];
  for (const part of combined.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") segments.pop();
    else segments.push(part);
  }
  return segments.join("/");
}

/** Pulls the title and paragraphs out of one chapter's HTML. Returns null for empty pages (covers etc.). */
export function parseChapter(html, indexForFallbackTitle) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll(NOISE).forEach((element) => element.remove());

  let title = null;
  const paragraphs = [];
  for (const element of doc.querySelectorAll(BLOCK_SELECTOR)) {
    // Skip container blocks (e.g. <blockquote><p>...</p></blockquote>) so inner text isn't duplicated.
    if (element.querySelector(BLOCK_SELECTOR)) continue;
    const text = normalizeSpace(element.textContent);
    if (!text) continue;
    if (HEADING.test(element.tagName) && !title) {
      title = text; // the first heading names the chapter
      continue;
    }
    paragraphs.push(text);
  }

  // Fallback for older EPUBs that wrap paragraphs in <div> instead of <p>.
  if (paragraphs.length === 0) {
    for (const div of doc.querySelectorAll("div")) {
      if (div.querySelector("div, " + BLOCK_SELECTOR)) continue;
      const text = normalizeSpace(div.textContent);
      if (text) paragraphs.push(text);
    }
  }

  if (paragraphs.length === 0) return null;
  return { title: title ?? `Section ${indexForFallbackTitle + 1}`, paragraphs };
}
