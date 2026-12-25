import { describe, it, expect } from "vitest";
import { classifySwipe, dampedOffset } from "../src/reader/input.js";

describe("interactive swipe helpers", () => {
  it("commits on distance threshold or fast flick", () => {
    // Past 22% of 400px (88px) even with low velocity
    expect(classifySwipe({ dx: -100, vx: -0.1, width: 400 })).toBe("next");
    expect(classifySwipe({ dx: 100, vx: 0.1, width: 400 })).toBe("prev");

    // Fast flick commits even with a short 30px swipe
    expect(classifySwipe({ dx: -30, vx: -0.6, width: 400 })).toBe("next");
    expect(classifySwipe({ dx: 30, vx: 0.6, width: 400 })).toBe("prev");
  });

  it("cancels short slow drags and velocity reversals", () => {
    expect(classifySwipe({ dx: -30, vx: -0.1, width: 400 })).toBeNull();
    expect(classifySwipe({ dx: -15, vx: -0.9, width: 400 })).toBeNull(); // too short to be intentional
    expect(classifySwipe({ dx: -30, vx: 0.6, width: 400 })).toBeNull(); // pulled back opposite direction
  });

  it("applies rubber-band damping only when movement is blocked", () => {
    expect(dampedOffset(-120, true)).toBe(-120);
    expect(dampedOffset(-120, false)).toBe(-30);
    expect(dampedOffset(600, false)).toBe(72); // capped
  });
});
