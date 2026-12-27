import {
  AuthorityVerifyingKey,
  Ciphertext,
  Digest,
  NullifierKeyCommitment,
  PublicKey,
  Resource,
  SecretKey,
  calculateLabelRef,
  calculateValueRefFromAuth,
  type UserPublicKeys,
} from "@anomaorg/anoma-app-sdk";
import { toHex } from "viem";
import { BSC } from "../chain/bsc";
import { hexToU8 } from "../util/hex";

const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const le = (n: bigint, bytes: number) =>
  Uint8Array.from({ length: bytes }, (_, i) => Number((n >> BigInt(8 * i)) & 0xffn));
const join = (...parts: Uint8Array[]) => Uint8Array.from(parts.flatMap((p) => [...p]));

/** A USDT record for `to`, encrypted the way the adapter's ResourcePayload blobs are laid out. */
export function simulatedRecord(to: UserPublicKeys, amount: bigint) {
  const resource = Resource.create(
    Digest.fromHex(BSC.transferLogicRef),
    calculateLabelRef(BSC.forwarder, BSC.usdt),
    amount,
    calculateValueRefFromAuth(new AuthorityVerifyingKey(to.authorityPublicKey), toHex(to.encryptionPublicKey)),
    false,
    Digest.fromHex(toHex(crypto.getRandomValues(new Uint8Array(32))).slice(2)),
    new NullifierKeyCommitment(to.nullifierKeyCommitment),
  );
  const e = resource.encode();
  const plain = join(
    b64(e.logicRef), b64(e.labelRef), le(e.quantity, 16), b64(e.valueRef),
    Uint8Array.of(e.isEphemeral ? 1 : 0), b64(e.nonce), b64(e.nkCommitment), b64(e.randSeed),
    le(20n, 8), hexToU8(BSC.forwarder), le(20n, 8), hexToU8(BSC.usdt),
  );
  const cipher = Ciphertext.encrypt(plain, new PublicKey(to.encryptionPublicKey), SecretKey.random()).inner();
  return {
    blob: toHex(join(cipher, Uint8Array.of(0, 0))),
    tag: `0x${resource.commitment().toHex()}` as `0x${string}`,
  };
}
