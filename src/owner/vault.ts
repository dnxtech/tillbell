import { hexToU8 } from "../util/hex";

export interface Sealed { v: 1; salt: string; iv: string; data: string }

const ITERATIONS = 600_000;
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

async function keyFrom(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function seal(seed: Uint8Array<ArrayBuffer>, passphrase: string, iterations = ITERATIONS): Promise<Sealed> {
  if (passphrase.length < 8) throw new Error("Use a passphrase of at least 8 characters");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await keyFrom(passphrase, salt, iterations);
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, seed));
  return { v: 1, salt: hex(salt), iv: hex(iv), data: hex(data) };
}

export async function unseal(sealed: Sealed, passphrase: string, iterations = ITERATIONS): Promise<Uint8Array<ArrayBuffer>> {
  const key = await keyFrom(passphrase, hexToU8(sealed.salt), iterations);
  try {
    return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: hexToU8(sealed.iv) }, key, hexToU8(sealed.data)));
  } catch {
    throw new Error("Wrong passphrase");
  }
}

export const backupCode = (seed: Uint8Array): string => hex(seed).replace(/(.{4})(?!$)/g, "$1 ");

export function seedFromBackupCode(code: string): Uint8Array<ArrayBuffer> {
  const compact = code.replace(/\s+/g, "").toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(compact)) throw new Error("That is not a backup code");
  return hexToU8(compact);
}
