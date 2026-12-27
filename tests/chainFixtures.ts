import { encodeAbiParameters } from "viem";
import { BSC } from "../src/chain/bsc";
import type { Log, Receipt } from "../src/chain/rpc";

export function payloadLog(r: { blob: `0x${string}`; tag: `0x${string}` }, tx: string, block: number, index = 0): Log {
  return {
    address: BSC.protocolAdapter,
    topics: [BSC.resourcePayloadTopic, r.tag],
    data: encodeAbiParameters([{ type: "uint256" }, { type: "bytes" }], [0n, r.blob]),
    transactionHash: tx,
    blockNumber: `0x${block.toString(16)}`,
    logIndex: `0x${index.toString(16)}`,
  };
}

export function receiptFor(
  tx: string,
  block: number,
  logs: Log[],
  commitments: `0x${string}`[],
  logicRefs: `0x${string}`[] = commitments.map(() => `0x${BSC.transferLogicRef}` as const),
): Receipt {
  const data = encodeAbiParameters(
    [{ type: "bytes32" }, { type: "bytes32[]" }, { type: "bytes32[]" }, { type: "bytes32[]" }, { type: "bytes32[]" }],
    [`0x${"00".repeat(32)}`, [], [], commitments, logicRefs],
  );
  const action: Log = {
    address: BSC.protocolAdapter,
    topics: [BSC.actionExecutedTopic],
    data,
    transactionHash: tx,
    blockNumber: `0x${block.toString(16)}`,
    logIndex: "0x63",
  };
  return { status: "0x1", logs: [...logs, action], blockNumber: action.blockNumber, transactionHash: tx };
}
