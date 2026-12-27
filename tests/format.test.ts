import { describe, expect, it } from "vitest";
import { formatUsdt, speechFor } from "../src/core/format";

const E = 10n ** 18n;

describe("amounts", () => {
  it.each([
    [E, "1"],
    [E / 2n, "0.50"],
    [(125n * E) / 100n, "1.25"],
    [(132n * E) / 10_000n, "0.0132"],
    [1234n * E, "1234"],
    [1n, "less than 0.0001"],
  ])("formats %s", (amount, text) => expect(formatUsdt(amount)).toBe(text));

  it("spells the token for speech", () => expect(speechFor(E)).toBe("1 U S D T received"));
});
