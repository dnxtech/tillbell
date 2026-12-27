import {
  KeyPair,
  createUserKeyringFromIkm,
  decodePayAddress,
  encodePayAddress,
  extractUserPublicKeys,
  type UserKeyring,
  type UserPublicKeys,
} from "@anomaorg/anoma-app-sdk";
import { toHex } from "viem";
import { z } from "zod";
import { hexToU8 } from "../util/hex";

const STALL_SALT = "tillbell:stall:v1";

export function stallKeyring(seed: Uint8Array<ArrayBuffer>): UserKeyring {
  if (seed.length !== 32) throw new Error("A stall seed is 32 bytes");
  return createUserKeyringFromIkm(seed, STALL_SALT);
}

export function payAddressOf(keyring: UserKeyring): string {
  return encodePayAddress(extractUserPublicKeys(keyring));
}

export interface TillKeys {
  name: string;
  payAddress: string;
  publicKeys: UserPublicKeys;
  encryptionKey: Uint8Array<ArrayBuffer>;
}

export function tillKeys(name: string, payAddress: string, encryptionKeyHex: string): TillKeys {
  const publicKeys = decodePayAddress(payAddress);
  const encryptionKey = hexToU8(encryptionKeyHex);
  if (toHex(KeyPair.derivePublicKey(encryptionKey)) !== toHex(publicKeys.encryptionPublicKey)) {
    throw new Error("This key does not belong to that Pay Address");
  }
  return { name, payAddress, publicKeys, encryptionKey };
}

const b64url = (text: string): string =>
  btoa(String.fromCharCode(...new TextEncoder().encode(text)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const unb64url = (code: string): string =>
  new TextDecoder().decode(
    Uint8Array.from(atob(code.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)),
  );

const pairing = z.object({
  v: z.literal(1),
  n: z.string().max(40),
  p: z.string(),
  e: z.string().regex(/^0x[0-9a-f]{64}$/),
});

export function pairingCode(keyring: UserKeyring, name: string): string {
  const data = { v: 1, n: name, p: payAddressOf(keyring), e: toHex(keyring.encryptionKeyPair.privateKey) };
  return b64url(JSON.stringify(data));
}

export function readPairingCode(code: string): TillKeys {
  let parsed;
  try {
    parsed = pairing.parse(JSON.parse(unb64url(code)));
  } catch {
    throw new Error("That is not a TillBell pairing code");
  }
  return tillKeys(parsed.n, parsed.p, parsed.e);
}
