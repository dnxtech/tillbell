import { describe, expect, it } from "vitest";
import { toHex } from "viem";
import { pairingCode, payAddressOf, readPairingCode, stallKeyring, tillKeys } from "../src/core/keys";

const stall = stallKeyring(new Uint8Array(32).fill(1));
const other = stallKeyring(new Uint8Array(32).fill(2));

describe("pairing", () => {
  it("round-trips the Pay Address and the encryption key", () => {
    const till = readPairingCode(pairingCode(stall, "Noodles"));
    expect(till.name).toBe("Noodles");
    expect(till.payAddress).toBe(payAddressOf(stall));
    expect(toHex(till.encryptionKey)).toBe(toHex(stall.encryptionKeyPair.privateKey));
  });

  it("carries no key that can spend or index", () => {
    const json = atob(pairingCode(stall, "Noodles").replace(/-/g, "+").replace(/_/g, "/"));
    expect(Object.keys(JSON.parse(json)).sort()).toEqual(["e", "n", "p", "v"]);
    for (const secret of [stall.authorityKeyPair.privateKey, stall.discoveryKeyPair.privateKey, stall.nullifierKeyPair.nk]) {
      expect(json).not.toContain(toHex(secret).slice(2));
    }
  });

  it("refuses a key that does not belong to the address", () => {
    expect(() => tillKeys("x", payAddressOf(stall), toHex(other.encryptionKeyPair.privateKey))).toThrow(/does not belong/);
  });

  it("refuses junk", () => {
    expect(() => readPairingCode("hello")).toThrow(/not a TillBell pairing code/);
  });
});
