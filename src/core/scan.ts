import { decodeAbiParameters } from "viem";
import { BSC } from "../chain/bsc";
import type { Chain, Log, Receipt } from "../chain/rpc";
import { strip } from "../util/hex";
import type { TillKeys } from "./keys";
import { checkRecord } from "./verify";

export interface Payment { txHash: string; blockNumber: number; amount: bigint }
export interface Notice { txHash: string; reason: string }
export interface ScanResult { payments: Payment[]; notices: Notice[]; pending: Log[]; seen: number }

const isPayload = (log: Log) =>
  log.address.toLowerCase() === BSC.protocolAdapter && log.topics[0] === BSC.resourcePayloadTopic;

const blobOf = (log: Log): string =>
  decodeAbiParameters([{ type: "uint256" }, { type: "bytes" }], log.data as `0x${string}`)[1];

/** Check 7: the second RPC's receipt holds the same record and lists the commitment with the transfer logic. */
function confirms(receipt: Receipt, log: Log, commitment: string): boolean {
  if (receipt.status !== "0x1") return false;
  const fromAdapter = receipt.logs.filter((l) => l.address.toLowerCase() === BSC.protocolAdapter);
  const sameRecord = fromAdapter.some(
    (l) => l.topics[0] === log.topics[0] && l.topics[1] === log.topics[1] && l.data === log.data,
  );
  return (
    sameRecord &&
    fromAdapter
      .filter((l) => l.topics[0] === BSC.actionExecutedTopic)
      .some((l) => {
        const [, , , commitments, logicRefs] = decodeAbiParameters(
          [{ type: "bytes32" }, { type: "bytes32[]" }, { type: "bytes32[]" }, { type: "bytes32[]" }, { type: "bytes32[]" }],
          l.data as `0x${string}`,
        );
        return commitments.some(
          (c, i) => strip(c) === commitment && strip(logicRefs[i] ?? "") === BSC.transferLogicRef,
        );
      })
  );
}

export async function inspectLogs(
  chain: Chain,
  keys: TillKeys,
  logs: Log[],
  announced: Set<string>,
): Promise<ScanResult> {
  const out: ScanResult = { payments: [], notices: [], pending: [], seen: 0 };
  for (const log of logs.filter(isPayload)) {
    out.seen += 1;
    const txHash = log.transactionHash;
    const check = checkRecord(keys, blobOf(log), log.topics[1]);
    if (check.kind === "not-ours") continue;
    if (check.kind === "ignored") {
      out.notices.push({ txHash, reason: check.reason });
      continue;
    }
    if (announced.has(check.commitment)) continue;
    const receipt = await chain.receipt(txHash);
    if (!receipt) {
      out.pending.push(log);
      continue;
    }
    if (!confirms(receipt, log, check.commitment)) {
      out.notices.push({ txHash, reason: "BNB Chain does not confirm this record" });
      continue;
    }
    announced.add(check.commitment);
    if (check.kind === "other-token") {
      out.notices.push({ txHash, reason: "Payment in another token, not counted" });
      continue;
    }
    const existing = out.payments.find((p) => p.txHash === txHash);
    if (existing) existing.amount += check.amount;
    else out.payments.push({ txHash, blockNumber: Number(log.blockNumber), amount: check.amount });
  }
  return out;
}

export async function scanRange(chain: Chain, keys: TillKeys, from: number, to: number, announced: Set<string>) {
  return inspectLogs(chain, keys, await chain.payloadLogs(from, to), announced);
}

export async function inspectTransaction(chain: Chain, keys: TillKeys, txHash: string, announced: Set<string>) {
  const receipt = await chain.receipt(txHash);
  return inspectLogs(chain, keys, receipt?.logs ?? [], announced);
}
