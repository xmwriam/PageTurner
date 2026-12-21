import { describe, it, expect, vi } from "vitest";
import {
  ALPHABET,
  CODE_LENGTH,
  SECRET_LENGTH,
  COMMAND,
  generateCode,
  generateSecret,
  normalizeCode,
  hasValidCodeLength,
  countRemotes,
  hasReader,
  buildRemoteUrl,
  isLocalhost,
} from "../src/shared/pairing-protocol.js";
import { createCommandHandler } from "../src/reader/remote-commands.js";

describe("pairing-protocol", () => {
  it("generates codes and secrets from the unambiguous alphabet", () => {
    const code = generateCode();
    const secret = generateSecret();
    expect(code).toHaveLength(CODE_LENGTH);
    expect(secret).toHaveLength(SECRET_LENGTH);
    expect([...code].every((ch) => ALPHABET.includes(ch))).toBe(true);
    expect([...secret].every((ch) => ALPHABET.includes(ch))).toBe(true);
  });

  it("normalizes typed codes and validates length", () => {
    expect(normalizeCode("ab-c 234")).toBe("ABC234");
    expect(hasValidCodeLength(normalizeCode("ab-c 234"))).toBe(true);
    expect(hasValidCodeLength(normalizeCode("AB12"))).toBe(false);
  });

  it("counts presence entries and builds fragment-based remote URLs", () => {
    const presence = { reader: [{}], "remote-a": [{}], "remote-b": [{}] };
    expect(hasReader(presence)).toBe(true);
    expect(countRemotes(presence)).toBe(2);

    const url = buildRemoteUrl({ secret: "SECRET123", baseUrl: "http://192.168.1.5:5173", currentHref: "http://localhost:5173/reader.html" });
    expect(url.href).toBe("http://192.168.1.5:5173/remote.html#s=SECRET123");
    expect(isLocalhost("localhost")).toBe(true);
    expect(isLocalhost("127.0.0.1")).toBe(true);
    expect(isLocalhost("192.168.1.5")).toBe(false);
  });
});

describe("createCommandHandler", () => {
  it("runs only allowlisted commands and reports activity", () => {
    const actions = {
      next: vi.fn(),
      prev: vi.fn(),
      zoomIn: vi.fn(),
      zoomOut: vi.fn(),
      chapterNext: vi.fn(),
      chapterPrev: vi.fn(),
      cycleTheme: vi.fn(),
      toggleAuto: vi.fn(),
      autoSlower: vi.fn(),
      autoFaster: vi.fn(),
      brightUp: vi.fn(),
      brightDown: vi.fn(),
      onActivity: vi.fn(),
    };
    const handle = createCommandHandler(actions);

    expect(handle(COMMAND.NEXT)).toBe(true);
    expect(actions.next).toHaveBeenCalledOnce();
    expect(actions.onActivity).toHaveBeenCalledOnce();

    expect(handle("toString")).toBe(false);
    expect(handle("__proto__")).toBe(false);
    expect(handle(null)).toBe(false);
    expect(actions.onActivity).toHaveBeenCalledOnce();
  });
});
