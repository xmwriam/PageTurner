import { describe, it, expect } from "vitest";
import { BookSession } from "../src/reader/book-session.js";

const sampleBook = {
  title: "Test Book",
  author: "Tester",
  format: "epub",
  chapters: [
    { title: "One", paragraphs: ["p0", "p1", "p2", "p3"] },
    { title: "Two", paragraphs: ["p0", "p1", "p2"] },
  ],
};

const fixedPageSize = (perPage) => (chapter) => {
  const starts = [];
  for (let i = 0; i < chapter.paragraphs.length; i += perPage) starts.push(i);
  return starts.length ? starts : [0];
};

describe("BookSession", () => {
  it("navigates across pages and chapters and stops at ends", () => {
    const session = new BookSession(sampleBook, fixedPageSize(2));
    expect(session.chapterIndex).toBe(0);
    expect(session.pageRange).toEqual({ from: 0, to: 2 });
    expect(session.prev()).toBe(false);

    expect(session.next()).toBe(true);
    expect(session.pageRange).toEqual({ from: 2, to: 4 });

    expect(session.next()).toBe(true);
    expect(session.chapterIndex).toBe(1);
    expect(session.pageRange).toEqual({ from: 0, to: 2 });

    expect(session.next()).toBe(true);
    expect(session.pageRange).toEqual({ from: 2, to: 3 });
    expect(session.isAtEnd).toBe(true);
    expect(session.next()).toBe(false);

    // Stepping backward crosses back into the last page of chapter 0.
    expect(session.prev()).toBe(true);
    expect(session.prev()).toBe(true);
    expect(session.chapterIndex).toBe(0);
    expect(session.pageIndex).toBe(1);
  });

  it("keeps the same passage when repaginating after a zoom change", () => {
    let perPage = 2;
    const session = new BookSession(sampleBook, (ch) => fixedPageSize(perPage)(ch), { chapter: 0, anchor: 2 });
    expect(session.pageIndex).toBe(1);

    perPage = 1;
    session.repaginate();
    expect(session.pageRange).toEqual({ from: 2, to: 3 });
    expect(session.position).toEqual({ chapter: 0, anchor: 2 });
  });

  it("clamps out-of-range saved chapters", () => {
    const session = new BookSession(sampleBook, fixedPageSize(2), { chapter: 99, anchor: 0 });
    expect(session.chapterIndex).toBe(1);
  });
});
