import { extractUserPublicKeys } from "@anomaorg/anoma-app-sdk";
import { describe, expect, it } from "vitest";
import { toHex } from "viem";
import type { Chain } from "../src/chain/rpc";
import { payAddressOf, stallKeyring, tillKeys } from "../src/core/keys";
import { createListener, localTillStore, memoryStore, type ListenerStatus } from "../src/till/listener";
import { payloadLog, receiptFor } from "./chainFixtures";
import { record } from "./fixtures";

const stall = stallKeyring(new Uint8Array(32).fill(1));
const keys = tillKeys("t", payAddressOf(stall), toHex(stall.encryptionKeyPair.privateKey));
const TX = `0x${"aa".repeat(32)}`;
const r = record(extractUserPublicKeys(stall));
const log = payloadLog(r, TX, 1000);

function setup() {
  const world = { head: 1003, down: false, clock: 0, ranges: [] as [number, number][] };
  const chain: Chain = {
    blockNumber: async () => {
      if (world.down) throw new Error("down");
      return world.head;
    },
    payloadLogs: async (from, to) => {
      world.ranges.push([from, to]);
      return from <= 1000 && to >= 1000 ? [log] : [];
    },
    receipt: async () => receiptFor(TX, 1000, [log], [r.tag]),
    isSpent: async () => false,
  };
  const paid: bigint[] = [];
  const statuses: ListenerStatus[] = [];
  const store = memoryStore();
  const make = () =>
    createListener({
      chain, keys, store,
      onPayment: (p) => paid.push(p.amount),
      onNotice: () => {},
      onStatus: (s) => statuses.push(s),
      now: () => world.clock,
    });
  return { world, paid, statuses, make };
}

describe("listener", () => {
  it("starts 100 blocks back and announces a payment once, also after a restart", async () => {
    const { world, paid, make } = setup();
    const listener = make();
    await listener.tick();
    world.head = 1010;
    await listener.tick();
    await make().tick();
    expect(world.ranges[0]).toEqual([901, 1000]);
    expect(world.ranges[1]).toEqual([1001, 1007]);
    expect(paid).toEqual([10n ** 18n]);
  });

  it("says when it may have missed payments", async () => {
    const { world, statuses, make } = setup();
    const listener = make();
    await listener.tick();
    world.head = 50_000;
    await listener.tick();
    expect(statuses.at(-1)).toMatchObject({ status: "listening", missed: true });
    expect(world.ranges.at(-1)).toEqual([40_998, 49_997]);
  });

  it("turns stale after 30 seconds without a good check", async () => {
    const { world, statuses, make } = setup();
    const listener = make();
    await listener.tick();
    world.down = true;
    world.clock = 29_000;
    await listener.tick();
    expect(statuses.at(-1)!.status).toBe("listening");
    world.clock = 31_000;
    await listener.tick();
    expect(statuses.at(-1)!.status).toBe("stale");
  });

  it("stores progress per stall", () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    localTillStore("abc", storage).save(5, ["x"]);
    expect(localTillStore("abc", storage).load()).toEqual({ lastBlock: 5, announced: ["x"] });
    expect(localTillStore("other", storage).load()).toEqual({ announced: [] });
  });
});
