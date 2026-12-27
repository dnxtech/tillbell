import {
  AuthorityVerifyingKey,
  ResourceWithLabel,
  calculateLabelRef,
  calculateValueRefFromAuth,
  type EncodedResource,
} from "@anomaorg/anoma-app-sdk";
import { toHex } from "viem";
import { BSC } from "../chain/bsc";
import { b64ToHex, hexToU8, strip } from "../util/hex";
import type { TillKeys } from "./keys";

export type Check =
  | { kind: "not-ours" }
  | { kind: "ignored"; reason: string }
  | { kind: "other-token"; commitment: string; token: string }
  | { kind: "payment"; commitment: string; amount: bigint; resource: EncodedResource };

/** Checks 1 to 6 and 9 of the spec. `tagHex` is absent when the record did not come from a chain log. */
export function checkRecord(keys: TillKeys, blobHex: string, tagHex?: string): Check {
  let opened;
  try {
    opened = ResourceWithLabel.fromEncrypted(hexToU8(blobHex), keys.encryptionKey);
  } catch {
    return { kind: "not-ours" };
  }
  const resource = opened.resource();
  const encoded = resource.encode();
  const commitment = resource.commitment().toHex();
  const ignored = (reason: string): Check => ({ kind: "ignored", reason });

  if (encoded.isEphemeral) return ignored("not a lasting record");
  if (b64ToHex(encoded.logicRef) !== BSC.transferLogicRef) return ignored("not an AnomaPay token record");
  const valueRef = calculateValueRefFromAuth(
    new AuthorityVerifyingKey(keys.publicKeys.authorityPublicKey),
    toHex(keys.publicKeys.encryptionPublicKey),
  ).toHex();
  const nkCommitment = strip(toHex(keys.publicKeys.nullifierKeyCommitment));
  if (b64ToHex(encoded.valueRef) !== valueRef || b64ToHex(encoded.nkCommitment) !== nkCommitment) {
    return ignored("this stall could not spend it");
  }
  if (encoded.quantity <= 0n) return ignored("zero amount");
  if (tagHex !== undefined && commitment !== strip(tagHex)) return ignored("does not match the on-chain record");

  const token = opened.erc20TokenAddress().toLowerCase() as `0x${string}`;
  if (b64ToHex(encoded.labelRef) !== calculateLabelRef(BSC.forwarder, token).toHex()) {
    return ignored("token label does not match");
  }
  if (token !== BSC.usdt) return { kind: "other-token", commitment, token };
  return { kind: "payment", commitment, amount: encoded.quantity, resource: encoded };
}
