import { describe, it, expect } from "vitest";
import { itemsToLines } from "../src/extract/pdf-pages.js";
import { buildChapters, removeRunningHeaders } from "../src/extract/pdf-layout.js";

const line = (text, { x = 72, x2 = 450, y = 700, size = 12 } = {}) => ({ text, x, x2, y, size });

describe("pdf extraction", () => {
  it("groups pdf.js text items on the same baseline into lines", () => {
    const items = [
      { str: "Hello", transform: [12, 0, 0, 12, 72, 700], width: 30, height: 12 },
      { str: "world", transform: [12, 0, 0, 12, 108, 700], width: 30, height: 12 },
      { str: "Next line", transform: [12, 0, 0, 12, 72, 680], width: 50, height: 12 },
    ];
    const lines = itemsToLines(items);
    expect(lines).toHaveLength(2);
    expect(lines[0].text).toBe("Hello world");
    expect(lines[1].text).toBe("Next line");
  });

  it("removes repeated running headers and bare page numbers", () => {
    const body = ["First page opening.", "Second page continues.", "Third page follows.", "Fourth page ends."];
    const pages = body.map((text, index) => [
      line("MY NOVEL", { y: 760 }),
      line(text, { y: 700 }),
      line(String(index + 1), { y: 50 }),
    ]);
    const cleaned = removeRunningHeaders(pages);
    expect(cleaned.map((p) => p.map((l) => l.text))).toEqual(body.map((text) => [text]));
  });

  it("joins hyphenated lines, splits paragraphs, and skips empty heading-only chapters", () => {
    const pages = [
      [
        line("PART I", { y: 740, size: 22 }),
        line("Chapter 1", { y: 700, size: 18 }),
        line("The wind blew in tor-", { y: 660, x: 72, x2: 450, size: 12 }),
        line("rents across the shore.", { y: 644, x: 72, x2: 260, size: 12 }),
        line("Then silence fell.", { y: 628, x: 96, x2: 240, size: 12 }),
      ],
    ];
    const chapters = buildChapters(pages);
    expect(chapters).toHaveLength(1);
    expect(chapters[0].title).toBe("PART I Chapter 1");
    expect(chapters[0].paragraphs).toEqual(["The wind blew in torrents across the shore.", "Then silence fell."]);
  });
});
