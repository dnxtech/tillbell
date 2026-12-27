import { extractUserPublicKeys } from "@anomaorg/anoma-app-sdk";
import { describe, expect, it } from "vitest";
import { toHex } from "viem";
import { payAddressOf, stallKeyring, tillKeys } from "../src/core/keys";
import { checkRecord } from "../src/core/verify";
import { record } from "./fixtures";

const stall = stallKeyring(new Uint8Array(32).fill(1));
const other = stallKeyring(new Uint8Array(32).fill(2));
const keys = tillKeys("t", payAddressOf(stall), toHex(stall.encryptionKeyPair.privateKey));
const me = extractUserPublicKeys(stall);
const them = extractUserPublicKeys(other);
const check = (r: { blob: string; tag: string }) => checkRecord(keys, r.blob, r.tag);

describe("checkRecord", () => {
  it("accepts a USDT payment to this stall", () => {
    const r = record(me);
    expect(check(r)).toMatchObject({ kind: "payment", amount: 10n ** 18n, commitment: r.commitment });
  });
  it("is silent about someone else's record", () => expect(check(record(them))).toEqual({ kind: "not-ours" }));
  it("is silent about junk", () => expect(checkRecord(keys, "0x1234", "0x" + "00".repeat(32))).toEqual({ kind: "not-ours" }));
  it.each([
    ["a record only the payer can spend", { spendableBy: them }, /could not spend/],
    ["an ephemeral record", { ephemeral: true }, /not a lasting record/],
    ["another logic", { logicRef: "22".repeat(32) }, /not an AnomaPay token/],
    ["a zero amount", { quantity: 0n }, /zero amount/],
    ["a wrong token label", { labelToken: "0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d" as const }, /label/],
  ])("ignores %s", (_, options, reason) => {
    expect(check(record(me, options))).toMatchObject({ kind: "ignored", reason: expect.stringMatching(reason) });
  });
  it("ignores a record that does not match its on-chain tag", () => {
    const r = record(me);
    expect(checkRecord(keys, r.blob, "0x" + "00".repeat(32))).toMatchObject({ kind: "ignored" });
  });
  it("does not count another token", () => {
    const usdc = "0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d" as const;
    expect(check(record(me, { token: usdc }))).toMatchObject({ kind: "other-token", token: usdc });
  });
});
