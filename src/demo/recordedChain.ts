import type { Chain, Receipt } from "../chain/rpc";

export interface Recording { name: string; payAddress: string; encryptionKey: string; receipts: Receipt[] }

/** The receipts of a past run of the simulation, served in place of a node. */
export function recordedChain(recording: Recording): Chain {
  return {
    blockNumber: async () => Math.max(0, ...recording.receipts.map((r) => Number(r.blockNumber))),
    payloadLogs: async () => [],
    receipt: async (txHash) => recording.receipts.find((r) => r.transactionHash === txHash) ?? null,
    isSpent: async () => false,
  };
}
