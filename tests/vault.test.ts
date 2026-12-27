import { describe, expect, it } from "vitest";
import { backupCode, seal, seedFromBackupCode, unseal } from "../src/owner/vault";

const seed = new Uint8Array(32).fill(9);

describe("vault", () => {
  it("round-trips with the passphrase only", async () => {
    const sealed = await seal(seed, "noodle cart 7", 1000);
    expect(await unseal(sealed, "noodle cart 7", 1000)).toEqual(seed);
    await expect(unseal(sealed, "noodle cart 8", 1000)).rejects.toThrow(/passphrase/);
  });

  it("refuses a short passphrase", async () => {
    await expect(seal(seed, "1234567", 1000)).rejects.toThrow(/8 characters/);
  });

  it("round-trips the backup code, ignoring spaces and case", () => {
    const code = backupCode(seed);
    expect(code).toMatch(/^([0-9a-f]{4} ){15}[0-9a-f]{4}$/);
    expect(seedFromBackupCode(` ${code.toUpperCase()} `)).toEqual(seed);
    expect(() => seedFromBackupCode("abcd")).toThrow(/backup code/);
  });
});
