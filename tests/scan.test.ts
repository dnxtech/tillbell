import { extractUserPublicKeys } from "@anomaorg/anoma-app-sdk";
import { describe, expect, it } from "vitest";
import { toHex } from "viem";
import type { Chain, Log, Receipt } from "../src/chain/rpc";
import { payAddressOf, stallKeyring, tillKeys } from "../src/core/keys";
import { inspectLogs, inspectTransaction } from "../src/core/scan";
import { payloadLog, receiptFor } from "./chainFixtures";
import { record } from "./fixtures";

const stall = stallKeyring(new Uint8Array(32).fill(1));
const keys = tillKeys("t", payAddressOf(stall), toHex(stall.encryptionKeyPair.privateKey));
const me = extractUserPublicKeys(stall);
const TX = `0x${"aa".repeat(32)}`;

const chainWith = (receipt: Receipt | null): Chain => ({
  blockNumber: async () => 100,
  payloadLogs: async () => [],
  receipt: async () => receipt,
  isSpent: async () => false,
});

describe("scan", () => {
  const a = record(me, { nonce: "01".repeat(32) });
  const b = record(me, { nonce: "02".repeat(32), quantity: 5n * 10n ** 17n });
  const logs: Log[] = [payloadLog(a, TX, 90, 0), payloadLog(b, TX, 90, 1)];
  const good = receiptFor(TX, 90, logs, [a.tag, b.tag]);

  it("adds the records of one transaction and announces it once", async () => {
    const announced = new Set<string>();
    const first = await inspectLogs(chainWith(good), keys, logs, announced);
    expect(first.payments).toEqual([{ txHash: TX, blockNumber: 90, amount: 15n * 10n ** 17n }]);
    expect((await inspectLogs(chainWith(good), keys, logs, announced)).payments).toEqual([]);
  });

  it("keeps a record pending until the receipt arrives", async () => {
    const out = await inspectLogs(chainWith(null), keys, logs, new Set());
    expect(out.payments).toEqual([]);
    expect(out.pending).toHaveLength(2);
  });

  it.each([
    ["the commitment is not in ActionExecuted", receiptFor(TX, 90, logs, [])],
    ["the logic is different", receiptFor(TX, 90, logs, [a.tag, b.tag], [`0x${"11".repeat(32)}`, `0x${"11".repeat(32)}`])],
    ["another contract emitted the event", { ...good, logs: good.logs.map((l) => ({ ...l, address: "0x" + "12".repeat(20) })) }],
    ["the transaction failed", { ...good, status: "0x0" }],
  ])("says nothing when %s", async (_, receipt) => {
    const out = await inspectLogs(chainWith(receipt), keys, logs, new Set());
    expect(out.payments).toEqual([]);
    expect(out.notices[0]!.reason).toMatch(/does not confirm/);
  });

  it("skips logs from another address", async () => {
    const forged = logs.map((l) => ({ ...l, address: "0x" + "12".repeat(20) }));
    expect((await inspectLogs(chainWith(good), keys, forged, new Set())).seen).toBe(0);
  });

  it("replays a transaction by hash", async () => {
    const out = await inspectTransaction(chainWith(good), keys, TX, new Set());
    expect(out.payments[0]!.amount).toBe(15n * 10n ** 17n);
  });
});
