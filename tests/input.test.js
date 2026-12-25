import { describe, it, expect } from "vitest";
import { detectSwipe } from "../src/reader/input.js";

describe("detectSwipe", () => {
  it("maps left swipe to next and right swipe to prev", () => {
    expect(detectSwipe({ x: 240, y: 300, time: 1000 }, { x: 140, y: 310, time: 1180 })).toBe("next");
    expect(detectSwipe({ x: 140, y: 300, time: 1000 }, { x: 240, y: 295, time: 1180 })).toBe("prev");
  });

  it("ignores short taps, vertical scrolls, and slow drags", () => {
    expect(detectSwipe({ x: 200, y: 300, time: 1000 }, { x: 180, y: 300, time: 1100 })).toBeNull();
    expect(detectSwipe({ x: 200, y: 300, time: 1000 }, { x: 140, y: 420, time: 1200 })).toBeNull();
    expect(detectSwipe({ x: 240, y: 300, time: 1000 }, { x: 120, y: 300, time: 2000 })).toBeNull();
  });
});
