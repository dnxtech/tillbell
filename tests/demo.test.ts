import { describe, expect, it } from "vitest";
import { tillKeys } from "../src/core/keys";
import { inspectTransaction } from "../src/core/scan";
import recorded from "../src/demo/recorded.json";
import { recordedChain, type Recording } from "../src/demo/recordedChain";

const data = recorded as Recording;

describe("recorded demo", () => {
  it("replays two payments that pass every check", async () => {
    const keys = tillKeys(data.name, data.payAddress, data.encryptionKey);
    const chain = recordedChain(data);
    const announced = new Set<string>();
    const amounts: bigint[] = [];
    for (const receipt of data.receipts) {
      const out = await inspectTransaction(chain, keys, receipt.transactionHash, announced);
      amounts.push(...out.payments.map((p) => p.amount));
    }
    expect(amounts).toEqual([10n ** 18n, 5n * 10n ** 17n]);
  });
});
