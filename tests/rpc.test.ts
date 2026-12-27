import { describe, expect, it } from "vitest";
import { BSC } from "../src/chain/bsc";
import { createChain } from "../src/chain/rpc";

type Call = { url: string; method: string; params: any[] };
function fake(answer: (c: Call) => unknown) {
  const calls: Call[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    const call = { url, method: body.method, params: body.params };
    calls.push(call);
    const out = answer(call);
    if (out instanceof Error) return new Response(JSON.stringify({ error: { message: out.message } }));
    return new Response(JSON.stringify({ result: out }));
  }) as unknown as typeof fetch;
  return { calls, fetcher };
}

describe("chain reader", () => {
  it("splits a long range into the RPC's chunks", async () => {
    const { calls, fetcher } = fake(() => []);
    await createChain(fetcher).payloadLogs(100, 10_199);
    expect(calls.map((c) => [c.params[0].fromBlock, c.params[0].toBlock])).toEqual([
      ["0x64", "0x13eb"], ["0x13ec", "0x2773"], ["0x2774", "0x27d7"],
    ]);
    expect(calls[0]!.params[0].address).toBe(BSC.protocolAdapter);
    expect(calls[0]!.params[0].topics).toEqual([BSC.resourcePayloadTopic]);
  });

  it("falls back to the next log RPC", async () => {
    const { calls, fetcher } = fake((c) => (c.url === BSC.logRpcs[0].url ? new Error("limit") : []));
    await createChain(fetcher).payloadLogs(1, 60);
    expect(calls.filter((c) => c.url === BSC.logRpcs[1].url)).toHaveLength(2);
  });

  it("asks the adapter whether a nullifier is spent", async () => {
    const { calls, fetcher } = fake(() => "0x0000000000000000000000000000000000000000000000000000000000000001");
    expect(await createChain(fetcher).isSpent("ab".repeat(32))).toBe(true);
    expect(calls[0]!.params[0]).toEqual({ to: BSC.protocolAdapter, data: "0xc1b0bed7" + "ab".repeat(32) });
  });

  it("returns null for an unknown receipt", async () => {
    const { fetcher } = fake(() => null);
    expect(await createChain(fetcher).receipt("0x01")).toBeNull();
  });
});
