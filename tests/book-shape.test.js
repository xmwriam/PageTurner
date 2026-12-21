import { describe, it, expect } from "vitest";
import { isBook, countParagraphs } from "../src/shared/book-shape.js";

describe("book-shape", () => {
  it("validates well-formed books and rejects malformed structures", () => {
    const valid = { title: "A", author: "B", format: "epub", chapters: [{ title: "Ch 1", paragraphs: ["Hello"] }] };
    expect(isBook(valid)).toBe(true);
    expect(countParagraphs(valid)).toBe(1);

    expect(isBook(null)).toBe(false);
    expect(isBook({})).toBe(false);
    expect(isBook({ chapters: [] })).toBe(false);
    expect(isBook({ chapters: [null] })).toBe(false);
    expect(isBook({ chapters: [{ paragraphs: [123] }] })).toBe(false);
  });
});
