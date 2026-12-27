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
import { BSC } from "../src/chain/bsc";
import { hexToU8 } from "../src/util/hex";

export interface RecordOptions {
  quantity?: bigint;
  token?: `0x${string}`;
  labelToken?: `0x${string}`;
  logicRef?: string;
  ephemeral?: boolean;
  spendableBy?: UserPublicKeys;
  nonce?: string;
}

const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const le = (n: bigint, bytes: number) =>
  Uint8Array.from({ length: bytes }, (_, i) => Number((n >> BigInt(8 * i)) & 0xffn));
const join = (...parts: Uint8Array[]) => Uint8Array.from(parts.flatMap((p) => [...p]));

export function record(to: UserPublicKeys, o: RecordOptions = {}) {
  const token = o.token ?? BSC.usdt;
  const owner = o.spendableBy ?? to;
  const resource = Resource.create(
    Digest.fromHex(o.logicRef ?? BSC.transferLogicRef),
    calculateLabelRef(BSC.forwarder, o.labelToken ?? token),
    o.quantity ?? 10n ** 18n,
    calculateValueRefFromAuth(new AuthorityVerifyingKey(owner.authorityPublicKey), toHex(owner.encryptionPublicKey)),
    o.ephemeral ?? false,
    Digest.fromHex(o.nonce ?? "11".repeat(32)),
    new NullifierKeyCommitment(owner.nullifierKeyCommitment),
  );
  const e = resource.encode();
  const plain = join(
    b64(e.logicRef), b64(e.labelRef), le(e.quantity, 16), b64(e.valueRef),
    Uint8Array.of(e.isEphemeral ? 1 : 0), b64(e.nonce), b64(e.nkCommitment), b64(e.randSeed),
    le(20n, 8), hexToU8(BSC.forwarder), le(20n, 8), hexToU8(token),
  );
  const cipher = Ciphertext.encrypt(plain, new PublicKey(to.encryptionPublicKey), SecretKey.random()).inner();
  const commitment = resource.commitment().toHex();
  return {
    blob: toHex(join(cipher, Uint8Array.of(0, 0))),
    tag: `0x${commitment}` as `0x${string}`,
    commitment,
  };
}
