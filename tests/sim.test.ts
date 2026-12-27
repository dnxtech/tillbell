import { describe, expect, it } from "vitest";
import { decodeFunctionData, encodeAbiParameters, toHex } from "viem";
import { payAddressOf, stallKeyring, tillKeys } from "../src/core/keys";
import { checkRecord } from "../src/core/verify";
import { adapterAbi, simulatePayment } from "../src/sim/pay";

const stall = stallKeyring(new Uint8Array(32).fill(1));
const payAddress = payAddressOf(stall);
const keys = tillKeys("t", payAddress, toHex(stall.encryptionKeyPair.privateKey));
const word = (n: number) => `0x${n.toString(16).padStart(64, "0")}`;

function node(version: string) {
  const sent: { to: string; data: `0x${string}` }[] = [];
  const fetcher = (async (_: string, init: RequestInit) => {
    const { method, params } = JSON.parse(String(init.body));
    const answers: Record<string, unknown> = {
      web3_clientVersion: version,
      eth_accounts: [`0x${"11".repeat(20)}`],
      eth_call: encodeAbiParameters([{ type: "bytes32" }], [word(0x2f34b762) as `0x${string}`]),
      eth_getTransactionReceipt: { status: "0x1" },
    };
    if (method === "eth_sendTransaction") {
      sent.push(params[0]);
      return new Response(JSON.stringify({ result: `0x${"ab".repeat(32)}` }));
    }
    return new Response(JSON.stringify({ result: answers[method] }));
  }) as unknown as typeof fetch;
  return { sent, fetcher };
}

describe("simulated payment", () => {
  it("refuses any node that is not a local anvil", async () => {
    const { sent, fetcher } = node("Geth/v1.5.0");
    await expect(simulatePayment({ url: "x", payAddress, amount: 1n, fetcher })).rejects.toThrow(/only runs against anvil/);
    expect(sent).toEqual([]);
  });

  it("sends a record that the stall's till accepts", async () => {
    const { sent, fetcher } = node("anvil/v1.11.0");
    await simulatePayment({ url: "x", payAddress, amount: 25n * 10n ** 17n, fetcher });
    const call = decodeFunctionData({ abi: adapterAbi, data: sent[0]!.data });
    const created = (call.args as any)[0].actions[0].resources[1];
    const check = checkRecord(keys, created.appData.resourcePayload[0].blob, created.tag);
    expect(check).toMatchObject({ kind: "payment", amount: 25n * 10n ** 17n });
  });

  it("says so when the node is not running", async () => {
    const down = (async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;
    await expect(simulatePayment({ url: "x", payAddress, amount: 1n, fetcher: down })).rejects.toThrow(
      /Cannot reach the simulation node/,
    );
  });

  it("refuses a zero amount", async () => {
    const { fetcher } = node("anvil/v1.11.0");
    await expect(simulatePayment({ url: "x", payAddress, amount: 0n, fetcher })).rejects.toThrow(/above zero/);
  });
});
