import type { Chain } from "../chain/rpc";
import type { TillKeys } from "../core/keys";
import { scanRange, type Notice, type Payment } from "../core/scan";

const CONFIRMATIONS = 3;
const MAX_CATCHUP = 9000; // the public log RPC keeps about 10,000 blocks
const STALE_AFTER_MS = 30_000;

export interface TillStore {
  load(): { lastBlock?: number; announced: string[] };
  save(lastBlock: number, announced: string[]): void;
}

export function localTillStore(
  payAddress: string,
  storage: Pick<Storage, "getItem" | "setItem"> = localStorage,
): TillStore {
  const key = `tillbell.seen.${payAddress}`;
  return {
    load() {
      const raw = storage.getItem(key);
      return raw ? (JSON.parse(raw) as { lastBlock: number; announced: string[] }) : { announced: [] };
    },
    save: (lastBlock, announced) => storage.setItem(key, JSON.stringify({ lastBlock, announced })),
  };
}

export function memoryStore(): TillStore {
  let state: { lastBlock?: number; announced: string[] } = { announced: [] };
  return {
    load: () => state,
    save: (lastBlock, announced) => void (state = { lastBlock, announced }),
  };
}

export interface ListenerStatus { status: "listening" | "stale"; lastOk: number; missed: boolean }

export function createListener(deps: {
  chain: Chain;
  keys: TillKeys;
  store: TillStore;
  onPayment(p: Payment): void;
  onNotice(n: Notice): void;
  onStatus(s: ListenerStatus): void;
  now?: () => number;
}): { tick(): Promise<void> } {
  const { chain, keys, store } = deps;
  const now = deps.now ?? Date.now;
  const saved = store.load();
  let lastBlock = saved.lastBlock;
  const announced = new Set(saved.announced);
  const reported = new Set<string>();
  let lastOk = now();
  let missed = false;

  return {
    async tick() {
      try {
        const head = (await chain.blockNumber()) - CONFIRMATIONS;
        let last = lastBlock ?? head - 100;
        if (head - last > MAX_CATCHUP) {
          missed = true;
          last = head - MAX_CATCHUP;
        }
        if (head > last) {
          const result = await scanRange(chain, keys, last + 1, head, announced);
          result.payments.forEach((p) => deps.onPayment(p));
          for (const n of result.notices) {
            if (reported.has(n.txHash + n.reason)) continue;
            reported.add(n.txHash + n.reason);
            deps.onNotice(n);
          }
          lastBlock = result.pending.length
            ? Math.min(...result.pending.map((l) => Number(l.blockNumber))) - 1
            : head;
          store.save(lastBlock, [...announced].slice(-500));
        }
        lastOk = now();
        deps.onStatus({ status: "listening", lastOk, missed });
      } catch {
        if (now() - lastOk > STALE_AFTER_MS) deps.onStatus({ status: "stale", lastOk, missed });
      }
    },
  };
}
