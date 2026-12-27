import { decodeFunctionResult, encodeFunctionData, parseAbi } from "viem";
import { BSC } from "../chain/bsc";

export async function rpc<T>(fetcher: typeof fetch, url: string, method: string, params: unknown[]): Promise<T> {
  const res = await fetcher(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  }).catch(() => {
    throw new Error("Cannot reach the simulation node. Start it with: npm run sim:start");
  });
  const body = (await res.json()) as { result?: T; error?: { message: string } };
  if (body.error) throw new Error(`${method}: ${body.error.message}`);
  return body.result as T;
}

/** Everything in src/sim forges payments, so it must never reach a real chain. */
export async function requireAnvil(fetcher: typeof fetch, url: string): Promise<void> {
  const version = await rpc<string>(fetcher, url, "web3_clientVersion", []);
  if (!version.toLowerCase().startsWith("anvil")) throw new Error("The simulator only runs against anvil");
}

const routerAbi = parseAbi(["function RISC_ZERO_VERIFIER_ROUTER() view returns (address)"]);

/** Replaces the proof verifier with a single STOP byte on the local fork: every proof is accepted. */
export async function switchOffProofs(url: string, fetcher: typeof fetch = (i, o) => fetch(i, o)): Promise<void> {
  await requireAnvil(fetcher, url);
  const data = encodeFunctionData({ abi: routerAbi, functionName: "RISC_ZERO_VERIFIER_ROUTER" });
  const out = await rpc<`0x${string}`>(fetcher, url, "eth_call", [{ to: BSC.protocolAdapter, data }, "latest"]);
  const router = decodeFunctionResult({ abi: routerAbi, functionName: "RISC_ZERO_VERIFIER_ROUTER", data: out });
  await rpc(fetcher, url, "anvil_setCode", [router, "0x00"]);
}
