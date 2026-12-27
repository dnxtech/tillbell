import { describe, expect, it } from "vitest";
import { browserSpeaker, keepAwake } from "../src/till/speaker";

describe("speaker", () => {
  it("speaks through the given synthesiser", () => {
    const said: string[] = [];
    class U { constructor(readonly text: string) {} }
    browserSpeaker({ speak: (u) => void said.push(u.text) }, U as never)("hello");
    expect(said).toEqual(["hello"]);
  });

  it("holds a wake lock and releases it", async () => {
    let released = 0;
    const nav = { wakeLock: { request: async () => ({ release: async () => void released++ }) } };
    const doc = { visibilityState: "visible", addEventListener() {}, removeEventListener() {} };
    (await keepAwake(nav as never, doc as never))();
    await Promise.resolve();
    expect(released).toBe(1);
  });

  it("carries on where wake lock is missing", async () => {
    const doc = { visibilityState: "visible", addEventListener() {}, removeEventListener() {} };
    await expect(keepAwake({} as never, doc as never)).resolves.toBeTypeOf("function");
  });
});
