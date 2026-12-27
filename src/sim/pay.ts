import { decodePayAddress } from "@anomaorg/anoma-app-sdk";
import {
  decodeFunctionResult,
  encodeFunctionData,
  encodePacked,
  keccak256,
  parseAbi,
  toHex,
} from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { BSC } from "../chain/bsc";
import { requireAnvil, rpc } from "./node";
import { simulatedRecord } from "./record";

export const adapterAbi = parseAbi([
  "struct Blob { uint8 deletionCriterion; bytes blob; }",
  "struct AppData { Blob[] resourcePayload; Blob[] discoveryPayload; Blob[] externalPayload; Blob[] applicationPayload; }",
  "struct Res { bool consumed; bytes32 tag; bytes32 logicRef; bytes32 commitmentTreeRoot; AppData appData; }",
  "struct Delta { uint256 x; uint256 y; }",
  "struct Action { Res[] resources; Delta unitDelta; bytes32 actionTreeRoot; }",
  "struct Tx { Action[] actions; bytes deltaProof; bytes aggregationProof; bytes32 kindTreeRoot; }",
  "function execute(Tx transaction)",
  "function RISC_ZERO_VERIFIER_SELECTOR() view returns (bytes4)",
  "function latestCommitmentTreeRoot() view returns (bytes32)",
  "function getKindTreeRoot() view returns (bytes32)",
]);

type Getter = "RISC_ZERO_VERIFIER_SELECTOR" | "latestCommitmentTreeRoot" | "getKindTreeRoot";

export async function simulatePayment(input: {
  url: string;
  payAddress: string;
  amount: bigint;
  fetcher?: typeof fetch;
}): Promise<{ txHash: `0x${string}` }> {
  const { url, amount } = input;
  const fetcher: typeof fetch = input.fetcher ?? ((i, o) => fetch(i, o));
  if (amount <= 0n) throw new Error("The amount must be above zero");
  const to = decodePayAddress(input.payAddress);
  await requireAnvil(fetcher, url);

  const read = async (functionName: Getter) => {
    const data = encodeFunctionData({ abi: adapterAbi, functionName });
    const out = await rpc<`0x${string}`>(fetcher, url, "eth_call", [{ to: BSC.protocolAdapter, data }, "latest"]);
    return decodeFunctionResult({ abi: adapterAbi, functionName, data: out }) as `0x${string}`;
  };

  const record = simulatedRecord(to, amount);
  const nullifier = toHex(crypto.getRandomValues(new Uint8Array(32)));
  const logicRef = `0x${BSC.transferLogicRef}` as `0x${string}`;
  const empty = { resourcePayload: [], discoveryPayload: [], externalPayload: [], applicationPayload: [] };

  // The adapter requires a signature by the key whose public point is the action's delta.
  const balance = privateKeyToAccount(generatePrivateKey());
  const x = BigInt(`0x${balance.publicKey.slice(4, 68)}`);
  const y = BigInt(`0x${balance.publicKey.slice(68)}`);
  const actionTreeRoot = keccak256(encodePacked(["bytes32", "bytes32"], [nullifier, record.tag]));
  const deltaProof = await balance.sign({
    hash: keccak256(encodePacked(["bytes32[]", "uint256", "uint256"], [[actionTreeRoot], x, y])),
  });

  const transaction = {
    actions: [
      {
        resources: [
          {
            consumed: true,
            tag: nullifier,
            logicRef,
            commitmentTreeRoot: await read("latestCommitmentTreeRoot"),
            appData: empty,
          },
          {
            consumed: false,
            tag: record.tag,
            logicRef,
            commitmentTreeRoot: `0x${"00".repeat(32)}` as `0x${string}`,
            appData: { ...empty, resourcePayload: [{ deletionCriterion: 1, blob: record.blob }] },
          },
        ],
        unitDelta: { x, y },
        actionTreeRoot,
      },
    ],
    deltaProof,
    aggregationProof: (await read("RISC_ZERO_VERIFIER_SELECTOR")).slice(0, 10) as `0x${string}`,
    kindTreeRoot: await read("getKindTreeRoot"),
  };

  const [from] = await rpc<string[]>(fetcher, url, "eth_accounts", []);
  const data = encodeFunctionData({ abi: adapterAbi, functionName: "execute", args: [transaction] });
  const txHash = await rpc<`0x${string}`>(fetcher, url, "eth_sendTransaction", [
    { from, to: BSC.protocolAdapter, data, gas: "0xf4240" },
  ]);
  for (let poll = 0; poll < 40; poll++) {
    const receipt = await rpc<{ status: string } | null>(fetcher, url, "eth_getTransactionReceipt", [txHash]);
    if (receipt) {
      if (receipt.status !== "0x1") throw new Error("The simulated payment was rejected by the adapter");
      return { txHash };
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("The local node did not mine the payment");
}
