import { describe, it, expect } from "vitest";
import { resolveZipPath, parseChapter } from "../src/extract/epub.js";
import { findCoverItem } from "../src/extract/epub-cover.js";

describe("epub extraction helpers", () => {
  it("resolves relative zip paths safely including spaces, #, and literal %", () => {
    expect(resolveZipPath("OEBPS/", "Text/ch01.xhtml")).toBe("OEBPS/Text/ch01.xhtml");
    expect(resolveZipPath("OEBPS/content/", "../Images/cover%201.jpg")).toBe("OEBPS/Images/cover 1.jpg");
    expect(resolveZipPath("OEBPS/", "ch1.xhtml#sec2")).toBe("OEBPS/ch1.xhtml");
    expect(resolveZipPath("OEBPS/", "100%_proof.xhtml")).toBe("OEBPS/100%_proof.xhtml");
  });

  it("extracts headings, paragraphs, inline formatting, lists, and blockquotes without duplicating nested blocks", () => {
    const html = `
      <html><body>
        <nav><p>Ignore nav</p></nav>
        <h1>Chapter One</h1>
        <p>First paragraph.</p>
        <p>She whispered, <em>“Don’t look back,”</em> and <strong>ran</strong>.</p>
        <blockquote><p>Quoted <i>line</i>.</p></blockquote>
        <ul><li>List item</li></ul>
      </body></html>`;
    const chapter = parseChapter(html, 0);
    expect(chapter).toEqual({
      title: "Chapter One",
      paragraphs: [
        "First paragraph.",
        {
          runs: [
            { text: "She whispered, " },
            { text: "“Don’t look back,”", em: true },
            { text: " and " },
            { text: "ran", strong: true },
            { text: "." },
          ],
        },
        {
          kind: "quote",
          runs: [{ text: "Quoted " }, { text: "line", em: true }, { text: "." }],
        },
        {
          kind: "item",
          runs: [{ text: "List item" }],
        },
      ],
    });
  });

  it("extracts Calibre-style inline CSS italics/bold and strips scripts safely", () => {
    const html = `
      <html><body>
        <p>Hello <span style="font-style: italic">world</span> <span style="font-weight: 700">bold</span><script>alert(1)</script></p>
      </body></html>`;
    const chapter = parseChapter(html, 0);
    expect(chapter.paragraphs).toEqual([
      {
        runs: [{ text: "Hello " }, { text: "world", em: true }, { text: " " }, { text: "bold", strong: true }],
      },
    ]);
  });

  it("falls back to leaf divs when an EPUB has no <p> elements", () => {
    const html = `<html><body><div class="wrap"><div>Line one</div><div>Line two</div></div></body></html>`;
    expect(parseChapter(html, 2)).toEqual({
      title: "Section 3",
      paragraphs: ["Line one", "Line two"],
    });
  });

  it("finds EPUB 3, EPUB 2, and heuristic cover items", () => {
    const parseOpf = (xml) => new DOMParser().parseFromString(xml, "application/xml");

    const epub3 = parseOpf(`<package><manifest><item id="c" href="img.jpg" media-type="image/jpeg" properties="cover-image"/></manifest></package>`);
    expect(findCoverItem(epub3)?.href).toBe("img.jpg");

    const epub2 = parseOpf(
      `<package><metadata><meta name="cover" content="c2"/></metadata><manifest><item id="c2" href="old.png" media-type="image/png"/></manifest></package>`,
    );
    expect(findCoverItem(epub2)?.href).toBe("old.png");

    const guess = parseOpf(`<package><manifest><item id="front" href="images/CoverArt.webp" media-type="image/webp"/></manifest></package>`);
    expect(findCoverItem(guess)?.href).toBe("images/CoverArt.webp");
  });
});
