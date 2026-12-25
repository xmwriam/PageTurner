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
import { normalizeParagraph } from "../shared/book-shape.js";

const HEADING = /^h[1-6]$/i;
const NOISE = "script, style, nav, sup.noteref, noscript, iframe, object";
const BLOCK_SELECTOR = "h1, h2, h3, h4, h5, h6, p, blockquote, li, pre";
const EM_TAGS = new Set(["EM", "I", "CITE"]);
const STRONG_TAGS = new Set(["STRONG", "B"]);
const CODE_TAGS = new Set(["CODE", "KBD", "SAMP", "TT"]);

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

function blockKindFor(element) {
  const tag = element.tagName.toUpperCase();
  if (HEADING.test(tag)) return "heading";
  if (tag === "PRE") return "code";
  if (tag === "BLOCKQUOTE" || element.closest("blockquote")) return "quote";
  if (tag === "LI" || element.closest("li")) return "item";
  return "p";
}

function inlineStyleFlags(element) {
  const style = element.getAttribute?.("style") ?? "";
  return {
    em: EM_TAGS.has(element.tagName) || /font-style\s*:\s*italic/i.test(style),
    strong: STRONG_TAGS.has(element.tagName) || /font-weight\s*:\s*(bold|[6-9]00)\b/i.test(style),
    code: CODE_TAGS.has(element.tagName),
  };
}

/** Walks an element's DOM tree and collects strictly allowlisted inline formatting runs. */
function collectInlineRuns(node, flags, out, preserveNewlines) {
  for (const child of node.childNodes) {
    if (child.nodeType === 3) {
      if (child.nodeValue) out.push({ text: child.nodeValue, ...flags });
      continue;
    }
    if (child.nodeType !== 1) continue;
    if (child.tagName === "BR") {
      out.push({ text: preserveNewlines ? "\n" : " ", ...flags });
      continue;
    }
    const added = inlineStyleFlags(child);
    collectInlineRuns(
      child,
      {
        em: flags.em || added.em,
        strong: flags.strong || added.strong,
        code: flags.code || added.code,
      },
      out,
      preserveNewlines,
    );
  }
}

function extractParagraph(element, kind = blockKindFor(element)) {
  const rawRuns = [];
  collectInlineRuns(element, { em: false, strong: false, code: false }, rawRuns, kind === "code");
  return normalizeParagraph(kind, rawRuns);
}

/** Pulls the title and structured paragraphs out of one chapter's HTML. Returns null for empty pages (covers etc.). */
export function parseChapter(html, indexForFallbackTitle) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll(NOISE).forEach((element) => element.remove());

  let title = null;
  const paragraphs = [];
  for (const element of doc.querySelectorAll(BLOCK_SELECTOR)) {
    // Skip container blocks (e.g. <blockquote><p>...</p></blockquote>) so inner text isn't duplicated.
    if (element.querySelector(BLOCK_SELECTOR)) continue;
    if (HEADING.test(element.tagName) && !title) {
      const headingText = normalizeSpace(element.textContent);
      if (headingText) {
        title = headingText; // the first heading names the chapter
        continue;
      }
    }
    const paragraph = extractParagraph(element);
    if (paragraph) paragraphs.push(paragraph);
  }

  // Fallback for older EPUBs that wrap paragraphs in <div> instead of <p>.
  if (paragraphs.length === 0) {
    for (const div of doc.querySelectorAll("div")) {
      if (div.querySelector("div, " + BLOCK_SELECTOR)) continue;
      const paragraph = extractParagraph(div, "p");
      if (paragraph) paragraphs.push(paragraph);
    }
  }

  if (paragraphs.length === 0) return null;
  return { title: title ?? `Section ${indexForFallbackTitle + 1}`, paragraphs };
}
