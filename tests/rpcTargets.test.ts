import { describe, expect, it } from "vitest";
import { createChain, simRpcs } from "../src/chain/rpc";

describe("chain reader targets", () => {
  it("sends every call to the node it was given", async () => {
    const urls: string[] = [];
    const fetcher = (async (url: string, init: RequestInit) => {
      urls.push(url);
      const { method } = JSON.parse(String(init.body));
      return new Response(JSON.stringify({ result: method === "eth_getLogs" ? [] : "0x1" }));
    }) as unknown as typeof fetch;
    const chain = createChain(fetcher, simRpcs("http://node:8545"));
    await chain.blockNumber();
    await chain.payloadLogs(1, 2);
    await chain.isSpent("ab".repeat(32));
    expect(urls).toEqual(["http://node:8545", "http://node:8545", "http://node:8545"]);
  });
});
