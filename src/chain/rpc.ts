import { strip } from "../util/hex";
import { BSC } from "./bsc";

export interface Log {
  address: string;
  topics: string[];
  data: string;
  transactionHash: string;
  blockNumber: string;
  logIndex: string;
}
export interface Receipt {
  status: string;
  logs: Log[];
  blockNumber: string;
  transactionHash: string;
}
export interface Chain {
  blockNumber(): Promise<number>;
  payloadLogs(from: number, to: number): Promise<Log[]>;
  receipt(txHash: string): Promise<Receipt | null>;
  isSpent(nullifierHex: string): Promise<boolean>;
}

const hexNum = (n: number) => `0x${n.toString(16)}`;

async function call<T>(fetcher: typeof fetch, url: string, method: string, params: unknown[]): Promise<T> {
  const res = await fetcher(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`${method}: HTTP ${res.status}`);
  const body = (await res.json()) as { result?: T; error?: { message: string } };
  if (body.error || body.result === undefined) throw new Error(`${method}: ${body.error?.message ?? "no result"}`);
  return body.result;
}

export interface Rpcs {
  logRpcs: readonly { url: string; maxRange: number }[];
  checkRpc: string;
}

/** One local node serves both roles. */
export const simRpcs = (url: string): Rpcs => ({ logRpcs: [{ url, maxRange: 5000 }], checkRpc: url });

export function createChain(fetcher: typeof fetch = (input, init) => fetch(input, init), rpcs: Rpcs = BSC): Chain {
  return {
    async blockNumber() {
      return Number(await call<string>(fetcher, rpcs.checkRpc, "eth_blockNumber", []));
    },
    async payloadLogs(from, to) {
      let failure: unknown = new Error("No log RPC");
      for (const rpc of rpcs.logRpcs) {
        try {
          const out: Log[] = [];
          for (let start = from; start <= to; start += rpc.maxRange) {
            const end = Math.min(start + rpc.maxRange - 1, to);
            const filter = {
              address: BSC.protocolAdapter,
              topics: [BSC.resourcePayloadTopic],
              fromBlock: hexNum(start),
              toBlock: hexNum(end),
            };
            out.push(...(await call<Log[]>(fetcher, rpc.url, "eth_getLogs", [filter])));
          }
          return out;
        } catch (error) {
          failure = error;
        }
      }
      throw failure;
    },
    receipt(txHash) {
      return call<Receipt | null>(fetcher, rpcs.checkRpc, "eth_getTransactionReceipt", [txHash]);
    },
    async isSpent(nullifierHex) {
      const data = `0xc1b0bed7${strip(nullifierHex)}`; // isNullifierContained(bytes32)
      const out = await call<string>(fetcher, rpcs.checkRpc, "eth_call", [{ to: BSC.protocolAdapter, data }, "latest"]);
      return BigInt(out) === 1n;
    },
  };
}
