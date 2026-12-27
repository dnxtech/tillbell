import { createUserKeyringFromIkm, encodePayAddress, extractUserPublicKeys, isValidPayAddress } from "@anomaorg/anoma-app-sdk";
import { describe, expect, it } from "vitest";
import { BSC } from "../src/chain/bsc";
import { b64ToHex, hexToU8, strip } from "../src/util/hex";

describe("scaffold", () => {
  it("loads the SDK in Node and makes a Pay Address", () => {
    const keyring = createUserKeyringFromIkm(new Uint8Array(32).fill(7), "tillbell:stall:v1");
    const address = encodePayAddress(extractUserPublicKeys(keyring));
    expect(isValidPayAddress(address)).toBe(true);
    expect(address).toHaveLength(184);
    expect(BSC.chainId).toBe(56);
  });

  it("converts hex and base64", () => {
    expect(strip("0xAbCd")).toBe("abcd");
    expect([...hexToU8("abcd")]).toEqual([171, 205]);
    expect(b64ToHex("q80=")).toBe("abcd");
  });
});
