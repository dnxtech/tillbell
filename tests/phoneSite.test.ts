import { describe, expect, it } from "vitest";
import { phoneSite } from "../src/ui/simNode";

describe("addresses put into QR codes", () => {
  it("swaps localhost for the computer's network address, so a phone can open it", () => {
    expect(phoneSite("http://localhost:5173/", "192.168.1.7")).toBe("http://192.168.1.7:5173/");
    expect(phoneSite("http://127.0.0.1:5173/", "192.168.1.7")).toBe("http://192.168.1.7:5173/");
  });

  it("leaves every other address alone", () => {
    expect(phoneSite("http://localhost:5173/", "")).toBe("http://localhost:5173/");
    expect(phoneSite("https://x.github.io/tillbell/", "192.168.1.7")).toBe("https://x.github.io/tillbell/");
  });
});
