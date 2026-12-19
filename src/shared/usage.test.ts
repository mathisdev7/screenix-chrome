import { describe, expect, test } from "bun:test";
import { addUsage, EMPTY_USAGE } from "./usage";

describe("addUsage", () => {
  test("counts recordings and their length in whole seconds", () => {
    const once = addUsage(EMPTY_USAGE, { kind: "recording", seconds: 12.4 }, 1000);
    const twice = addUsage(once, { kind: "recording", seconds: 30.3 }, 2000);
    expect(twice.recordings).toBe(2);
    expect(twice.recordedSeconds).toBe(42);
  });

  test("keeps clean and watermarked exports apart", () => {
    const clean = addUsage(EMPTY_USAGE, { kind: "export", watermarked: false }, 1000);
    const both = addUsage(clean, { kind: "export", watermarked: true }, 2000);
    expect(both.cleanExports).toBe(1);
    expect(both.watermarkedExports).toBe(1);
  });

  test("counts share links", () => {
    expect(addUsage(EMPTY_USAGE, { kind: "share" }, 1000).shareLinks).toBe(1);
  });

  test("remembers the first and last use", () => {
    const first = addUsage(EMPTY_USAGE, { kind: "share" }, 1000);
    const later = addUsage(first, { kind: "export", watermarked: false }, 5000);
    expect(later.firstUsedAt).toBe(1000);
    expect(later.lastUsedAt).toBe(5000);
  });

  test("ignores negative recording lengths", () => {
    expect(addUsage(EMPTY_USAGE, { kind: "recording", seconds: -3 }, 1000).recordedSeconds).toBe(0);
  });
});
