import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createKeepAwake } from "../src/reader/keep-awake.js";
import { createAutoTurn, AUTO_LIMITS } from "../src/reader/auto-turn.js";

describe("createKeepAwake", () => {
  it("releases a newly resolved lock if usage stopped while acquiring", async () => {
    let inUse = true;
    let resolveLock;
    const release = vi.fn().mockResolvedValue(undefined);
    const wakeLock = {
      request: vi.fn(
        () =>
          new Promise((resolve) => {
            resolveLock = () => resolve({ release, addEventListener: vi.fn() });
          }),
      ),
    };

    const awake = createKeepAwake({ isInUse: () => inUse, wakeLock });
    const pendingTick = awake.tick();
    inUse = false;
    resolveLock();
    await pendingTick;

    expect(release).toHaveBeenCalledOnce();
    expect(awake.status()).toBe("off");
  });

  it("reports idle after inactivity timeout and reacquires on activity", async () => {
    let currentTime = 0;
    const release = vi.fn().mockResolvedValue(undefined);
    const wakeLock = { request: vi.fn().mockResolvedValue({ release, addEventListener: vi.fn() }) };

    const awake = createKeepAwake({ isInUse: () => true, idleMs: 1000, wakeLock, now: () => currentTime });
    await awake.tick();
    expect(awake.status()).toBe("awake");

    currentTime = 2000;
    await awake.tick();
    expect(release).toHaveBeenCalledOnce();
    expect(awake.status()).toBe("idle");

    await awake.markActive();
    expect(awake.status()).toBe("awake");
  });
});

describe("createAutoTurn", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("turns pages on schedule and stops automatically at the end of the book", () => {
    let page = 0;
    const auto = createAutoTurn({
      turn: () => page++,
      isAtEnd: () => page >= 2,
    });

    auto.adjust(-AUTO_LIMITS.initial); // clamps to min (5s)
    expect(auto.state.seconds).toBe(AUTO_LIMITS.min);

    auto.toggle();
    expect(auto.state.on).toBe(true);

    vi.advanceTimersByTime(AUTO_LIMITS.min * 1000 * 3);
    expect(page).toBe(2);
    expect(auto.state.on).toBe(false);
  });
});
