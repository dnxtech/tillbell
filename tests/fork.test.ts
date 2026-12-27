import { describe, expect, it } from "vitest";
import { anvilArgs } from "../scripts/sim/fork";

describe("fork node", () => {
  it("listens only on this machine unless asked", () => {
    expect(anvilArgs({ port: 8545, lan: false })).toContain("127.0.0.1");
    expect(anvilArgs({ port: 8545, lan: true })).toContain("0.0.0.0");
    expect(anvilArgs({ port: 8545, lan: false })).toEqual(expect.arrayContaining(["--fork-url", "--block-time", "1"]));
  });
});
