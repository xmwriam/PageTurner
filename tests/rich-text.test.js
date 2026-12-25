import { describe, it, expect } from "vitest";
import { isBook, isParagraph, normalizeParagraph, paragraphPlainText } from "../src/shared/book-shape.js";
import { renderParagraphNode } from "../src/reader/page-view.js";

describe("rich text schema & safe renderer", () => {
  it("normalizes whitespace across runs and compacts plain paragraphs to strings", () => {
    expect(normalizeParagraph("p", [{ text: "  Hello   " }, { text: "  world  " }])).toBe("Hello world");

    expect(
      normalizeParagraph("p", [
        { text: "  She said,   " },
        { text: "  quietly  ", em: true },
        { text: "   now.  " },
      ]),
    ).toEqual({
      runs: [{ text: "She said, " }, { text: "quietly ", em: true }, { text: "now." }],
    });
  });

  it("validates rich paragraphs and rejects disallowed block kinds or malformed runs", () => {
    expect(isParagraph("Plain")).toBe(true);
    expect(isParagraph({ kind: "quote", runs: [{ text: "Hi", em: true }] })).toBe(true);
    expect(isParagraph({ kind: "script", runs: [{ text: "bad" }] })).toBe(false);
    expect(isParagraph({ runs: [] })).toBe(false);
    expect(isParagraph({ runs: [{ text: "ok", em: "yes" }] })).toBe(false);

    const mixedBook = {
      title: "Mixed",
      author: "A",
      format: "epub",
      chapters: [{ title: "Ch 1", paragraphs: ["Plain", { kind: "quote", runs: [{ text: "Styled", strong: true }] }] }],
    };
    expect(isBook(mixedBook)).toBe(true);
    expect(paragraphPlainText(mixedBook.chapters[0].paragraphs[1])).toBe("Styled");
  });

  it("renders rich blocks and nested emphasis via DOM nodes without interpreting HTML", () => {
    const quote = renderParagraphNode(
      {
        kind: "quote",
        runs: [
          { text: "Keep " },
          { text: "calm", em: true, strong: true },
          { text: " <img src=x onerror=alert(1)>" },
        ],
      },
      4,
    );

    expect(quote.tagName).toBe("BLOCKQUOTE");
    expect(quote.dataset.pIndex).toBe("4");
    expect(quote.querySelector("img")).toBeNull();
    expect(quote.querySelector("strong > em")?.textContent).toBe("calm");
    expect(quote.textContent).toBe("Keep calm <img src=x onerror=alert(1)>");

    const codeBlock = renderParagraphNode({ kind: "code", runs: [{ text: "const x = 1;" }] });
    expect(codeBlock.tagName).toBe("PRE");
    expect(codeBlock.querySelector("code")?.textContent).toBe("const x = 1;");
  });
});
