import { describe, it, expect } from "vitest";
import { splitIntoPages } from "../src/reader/paginator.js";

describe("splitIntoPages", () => {
  it("handles empty and single-paragraph chapters", () => {
    expect(splitIntoPages(0, () => true)).toEqual([0]);
    expect(splitIntoPages(1, () => false)).toEqual([0]);
  });

  it("puts all paragraphs on one page when everything fits", () => {
    expect(splitIntoPages(12, () => true)).toEqual([0]);
  });

  it("keeps at least one paragraph per page even when nothing fits", () => {
    expect(splitIntoPages(4, () => false)).toEqual([0, 1, 2, 3]);
  });

  it("splits exact page boundaries for variable paragraph heights", () => {
    const heights = [40, 40, 30, 80, 30, 30, 30, 120, 20, 20];
    const pageHeight = 100;
    const fits = (from, to) => {
      let sum = 0;
      for (let i = from; i < to; i++) sum += heights[i];
      return sum <= pageHeight;
    };
    // Page 0: [0,1] = 80 (adding 2 -> 110 > 100)
    // Page 1: [2] = 30 (adding 3 -> 110 > 100)
    // Page 2: [3] = 80 (adding 4 -> 110 > 100)
    // Page 3: [4,5,6] = 90 (adding 7 -> 210 > 100)
    // Page 4: [7] = 120 (oversized single paragraph)
    // Page 5: [8,9] = 40
    expect(splitIntoPages(heights.length, fits)).toEqual([0, 2, 3, 4, 7, 8]);
  });

  it("uses far fewer measurements than linear scanning on large chapters", () => {
    let calls = 0;
    const fits = (from, to) => {
      calls++;
      return to - from <= 25;
    };
    const starts = splitIntoPages(500, fits);
    expect(starts).toHaveLength(20);
    expect(starts[0]).toBe(0);
    expect(starts[19]).toBe(475);
    expect(calls).toBeLessThan(250); // linear scan would need ~500 calls
  });
});
