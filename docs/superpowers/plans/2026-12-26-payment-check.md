# Real payment check Implementation Plan

**Goal:** Receive about 1 USDT from the official AnomaPay app on BNB Smart Chain mainnet, match it on-chain with an encryption key only, then withdraw it.
**Architecture:** A tested core (`src/chain`, `src/core`, `src/anomapay`, `src/owner`) driven by small scripts; the builder runs every step that moves money. The same core is what the web app later imports.
**Tech Stack:** Node 22+, npm, TypeScript 5.9.3, Vitest 5.1.2, `@anomaorg/anoma-app-sdk` 2.0.1, `@anomaorg/arm-bindings` 2.0.0, viem 2.58.15, zod 4.6.7
**Source spec:** docs/superpowers/specs/2026-12-26-tillbell-design.md

This is the first plan. Tasks 1.1 to 1.10 are the phases of the one check; no other plan starts before Task 1.10 passes.
The SDK and service interfaces below were read from published type files and the official app's script and have **not
been compiled or run**. If a signature differs from the installed package, the installed `.d.ts` wins: report BLOCKED
with the difference. If a step fails at Task 1.8 or 1.10, follow spec §9.3; do not work around it.

---

### Task 1.1: Project scaffold that loads the SDK in Node

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vitest.config.ts`
- Create: `scripts/nodeWasm.ts`
- Create: `src/chain/bsc.ts`
- Create: `src/util/hex.ts`
- Modify: `.gitignore`
- Test: `tests/setup.ts`
- Test: `tests/scaffold.test.ts`

**Effort:** medium
**Model tier:** standard
**Provides:** `BSC: pinned chain 56 constants from src/chain/bsc`, `strip(h: string): string; hexToU8(h: string): Uint8Array<ArrayBuffer>; b64ToHex(b64: string): string`

- [ ] **Step 1: Write the failing test**
      `tests/scaffold.test.ts`
      ```ts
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
      ```
- [ ] **Step 2: Create the project files**
      `package.json`
      ```json
      {
        "name": "tillbell",
        "private": true,
        "version": "0.1.0",
        "type": "module",
        "license": "MIT",
        "engines": { "node": ">=22" },
        "scripts": {
          "dev": "vite",
          "build": "tsc -p tsconfig.json && vite build",
          "preview": "vite preview",
          "test": "vitest run",
          "typecheck": "tsc -p tsconfig.json",
          "spike:keys": "tsx scripts/spike/keys.ts",
          "spike:watch": "tsx scripts/spike/watch.ts",
          "spike:cashout": "tsx scripts/spike/cashout.ts",
          "spike:spend-with-till-keys": "tsx scripts/spike/spendWithTillKeys.ts",
          "demo:publish": "tsx scripts/demo/publish.ts",
          "demo:verify": "tsx scripts/demo/verify.ts"
        },
        "dependencies": {
          "@anomaorg/anoma-app-sdk": "2.0.1",
          "@anomaorg/arm-bindings": "2.0.0",
          "qrcode": "1.5.4",
          "react": "19.3.1",
          "react-dom": "19.3.1",
          "viem": "2.58.15",
          "zod": "4.6.7"
        },
        "devDependencies": {
          "@testing-library/dom": "^10.4.0",
          "@testing-library/react": "16.3.3",
          "@types/node": "^22.10.0",
          "@types/qrcode": "1.5.6",
          "@types/react": "19.3.4",
          "@types/react-dom": "19.3.0",
          "@vitejs/plugin-react": "6.4.0",
          "jsdom": "31.3.0",
          "tsx": "4.23.16",
          "typescript": "5.9.3",
          "vite": "8.4.6",
          "vitest": "5.1.2"
        }
      }
      ```
      `tsconfig.json`
      ```json
      {
        "compilerOptions": {
          "target": "ES2023",
          "lib": ["ES2023", "DOM", "DOM.Iterable"],
          "module": "ESNext",
          "moduleResolution": "Bundler",
          "jsx": "react-jsx",
          "strict": true,
          "noUncheckedIndexedAccess": true,
          "noEmit": true,
          "skipLibCheck": true,
          "resolveJsonModule": true,
          "types": ["node", "vite/client"]
        },
        "include": ["src", "scripts", "tests", "*.config.ts"]
      }
      ```
      `vitest.config.ts`
      ```ts
      import { defineConfig } from "vitest/config";

      export default defineConfig({
        test: { environment: "node", setupFiles: ["./tests/setup.ts"], testTimeout: 30_000 },
      });
      ```
      `scripts/nodeWasm.ts`
      ```ts
      // The crypto bindings load their .wasm with fetch(file URL), which Node's fetch does not support.
      // Import this first in tests and scripts. The browser build never imports it.
      import { readFile } from "node:fs/promises";

      const realFetch = globalThis.fetch;
      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const href = input instanceof Request ? input.url : String(input);
        if (href.startsWith("file:")) {
          return new Response(await readFile(new URL(href)), { headers: { "content-type": "application/wasm" } });
        }
        return realFetch(input, init);
      }) as typeof fetch;
      ```
      `tests/setup.ts`
      ```ts
      import "../scripts/nodeWasm";

      // UI tests run in jsdom and never touch the crypto bindings.
      if (typeof window === "undefined") {
        const { initSdk } = await import("@anomaorg/anoma-app-sdk");
        await initSdk();
      }
      ```
      `src/chain/bsc.ts`
      ```ts
      // Pinned from AnomaPay's live configuration on 2026-12-26. The till trusts these, not a remote config.
      export const BSC = {
        chainId: 56,
        network: "bsc",
        protocolAdapter: "0x96f77c57a9fd3c3bd9fa249ded3d81335bfd053b",
        forwarder: "0x4902fdf89caa9f5957892367fe6ef2fa65daa607",
        usdt: "0x55d398326f99059ff775485246999027b3197955",
        usdtDecimals: 18,
        transferLogicRef: "bcab4a348e091a47923a602d09d79077ff8a31f227355c9acdf628b6900db9f3",
        resourcePayloadTopic: "0x3a134d01c07803003c63301717ddc4612e6c47ae408eeea3222cded532d02ae6",
        actionExecutedTopic: "0x4ce7c1102060be4f28b229199140fdd5112d4214fe9541bc9b23541e4592cc32",
        logRpcs: [
          { url: "https://bsc-rpc.publicnode.com", maxRange: 5000 },
          { url: "https://1rpc.io/bnb", maxRange: 50 },
        ],
        checkRpc: "https://bsc-dataseed.bnbchain.org",
        backend: "https://pay.v2.prod.heliax.app",
        indexer: "https://galileo.v2.prod.heliax.app",
        appSendUrl: "https://anomapay.app/send?address=",
        explorerTx: "https://bscscan.com/tx/",
      } as const;
      ```
      `src/util/hex.ts`
      ```ts
      export const strip = (h: string): string => h.toLowerCase().replace(/^0x/, "");

      export function hexToU8(h: string): Uint8Array<ArrayBuffer> {
        const s = strip(h);
        if (s.length % 2 !== 0 || /[^0-9a-f]/.test(s)) throw new Error("Not a hex string");
        const out = new Uint8Array(s.length / 2);
        for (let i = 0; i < out.length; i++) out[i] = Number.parseInt(s.slice(i * 2, i * 2 + 2), 16);
        return out;
      }

      export const b64ToHex = (b64: string): string =>
        Array.from(atob(b64), (c) => c.charCodeAt(0).toString(16).padStart(2, "0")).join("");
      ```
      Append to `.gitignore`:
      ```
      node_modules/
      dist/
      .spike/
      ```
- [ ] **Step 3: Install**
      Run: `npm install`
      Expected: exit 0. `package-lock.json` is written (a lockfile, committed with the task).
- [ ] **Step 4: Run to confirm it passes**
      Run: `npx vitest run tests/scaffold.test.ts && npm run typecheck`
      Expected: PASS
- [ ] **Step 5: Commit (kernel-performed — no agent runs this)**
      Message: `chore: scaffold project that loads the AnomaPay SDK in Node`

---

### Task 1.2: BNB Chain reader

**Files:**
- Create: `src/chain/rpc.ts`
- Test: `tests/rpc.test.ts`

**Depends on:** Task 1.1
**Effort:** medium
**Model tier:** standard
**Provides:** `interface Log { address: string; topics: string[]; data: string; transactionHash: string; blockNumber: string; logIndex: string }`, `interface Chain { blockNumber(): Promise<number>; payloadLogs(from: number, to: number): Promise<Log[]>; receipt(txHash: string): Promise<Receipt | null>; isSpent(nullifierHex: string): Promise<boolean> }`, `createChain(fetcher?: typeof fetch): Chain`
**Requires:** `BSC: pinned chain 56 constants from src/chain/bsc`, `strip(h: string): string; hexToU8(h: string): Uint8Array<ArrayBuffer>; b64ToHex(b64: string): string`

- [ ] **Step 1: Write the failing test**
      `tests/rpc.test.ts`
      ```ts
      import { describe, expect, it } from "vitest";
      import { BSC } from "../src/chain/bsc";
      import { createChain } from "../src/chain/rpc";

      type Call = { url: string; method: string; params: any[] };
      function fake(answer: (c: Call) => unknown) {
        const calls: Call[] = [];
        const fetcher = (async (url: string, init: RequestInit) => {
          const body = JSON.parse(String(init.body));
          const call = { url, method: body.method, params: body.params };
          calls.push(call);
          const out = answer(call);
          if (out instanceof Error) return new Response(JSON.stringify({ error: { message: out.message } }));
          return new Response(JSON.stringify({ result: out }));
        }) as unknown as typeof fetch;
        return { calls, fetcher };
      }

      describe("chain reader", () => {
        it("splits a long range into the RPC's chunks", async () => {
          const { calls, fetcher } = fake(() => []);
          await createChain(fetcher).payloadLogs(100, 10_199);
          expect(calls.map((c) => [c.params[0].fromBlock, c.params[0].toBlock])).toEqual([
            ["0x64", "0x13eb"], ["0x13ec", "0x2773"], ["0x2774", "0x27d7"],
          ]);
          expect(calls[0]!.params[0].address).toBe(BSC.protocolAdapter);
          expect(calls[0]!.params[0].topics).toEqual([BSC.resourcePayloadTopic]);
        });

        it("falls back to the next log RPC", async () => {
          const { calls, fetcher } = fake((c) => (c.url === BSC.logRpcs[0].url ? new Error("limit") : []));
          await createChain(fetcher).payloadLogs(1, 60);
          expect(calls.filter((c) => c.url === BSC.logRpcs[1].url)).toHaveLength(2);
        });

        it("asks the adapter whether a nullifier is spent", async () => {
          const { calls, fetcher } = fake(() => "0x0000000000000000000000000000000000000000000000000000000000000001");
          expect(await createChain(fetcher).isSpent("ab".repeat(32))).toBe(true);
          expect(calls[0]!.params[0]).toEqual({ to: BSC.protocolAdapter, data: "0xc1b0bed7" + "ab".repeat(32) });
        });

        it("returns null for an unknown receipt", async () => {
          const { fetcher } = fake(() => null);
          expect(await createChain(fetcher).receipt("0x01")).toBeNull();
        });
      });
      ```
- [ ] **Step 2: Run to confirm it fails**
      Run: `npx vitest run tests/rpc.test.ts`
      Expected: FAIL — cannot find `../src/chain/rpc`
- [ ] **Step 3: Minimal implementation**
      `src/chain/rpc.ts`
      ```ts
      import { strip } from "../util/hex";
      import { BSC } from "./bsc";

      export interface Log {
        address: string;
        topics: string[];
        data: string;
        transactionHash: string;
        blockNumber: string;
        logIndex: string;
      }
      export interface Receipt {
        status: string;
        logs: Log[];
        blockNumber: string;
        transactionHash: string;
      }
      export interface Chain {
        blockNumber(): Promise<number>;
        payloadLogs(from: number, to: number): Promise<Log[]>;
        receipt(txHash: string): Promise<Receipt | null>;
        isSpent(nullifierHex: string): Promise<boolean>;
      }

      const hexNum = (n: number) => `0x${n.toString(16)}`;

      async function call<T>(fetcher: typeof fetch, url: string, method: string, params: unknown[]): Promise<T> {
        const res = await fetcher(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
          signal: AbortSignal.timeout(10_000),
        });
        if (!res.ok) throw new Error(`${method}: HTTP ${res.status}`);
        const body = (await res.json()) as { result?: T; error?: { message: string } };
        if (body.error || body.result === undefined) throw new Error(`${method}: ${body.error?.message ?? "no result"}`);
        return body.result;
      }

      export function createChain(fetcher: typeof fetch = (input, init) => fetch(input, init)): Chain {
        return {
          async blockNumber() {
            return Number(await call<string>(fetcher, BSC.checkRpc, "eth_blockNumber", []));
          },
          async payloadLogs(from, to) {
            let failure: unknown = new Error("No log RPC");
            for (const rpc of BSC.logRpcs) {
              try {
                const out: Log[] = [];
                for (let start = from; start <= to; start += rpc.maxRange) {
                  const end = Math.min(start + rpc.maxRange - 1, to);
                  const filter = {
                    address: BSC.protocolAdapter,
                    topics: [BSC.resourcePayloadTopic],
                    fromBlock: hexNum(start),
                    toBlock: hexNum(end),
                  };
                  out.push(...(await call<Log[]>(fetcher, rpc.url, "eth_getLogs", [filter])));
                }
                return out;
              } catch (error) {
                failure = error;
              }
            }
            throw failure;
          },
          receipt(txHash) {
            return call<Receipt | null>(fetcher, BSC.checkRpc, "eth_getTransactionReceipt", [txHash]);
          },
          async isSpent(nullifierHex) {
            const data = `0xc1b0bed7${strip(nullifierHex)}`; // isNullifierContained(bytes32)
            const out = await call<string>(fetcher, BSC.checkRpc, "eth_call", [{ to: BSC.protocolAdapter, data }, "latest"]);
            return BigInt(out) === 1n;
          },
        };
      }
      ```
- [ ] **Step 4: Run to confirm it passes**
      Run: `npx vitest run tests/rpc.test.ts && npm run typecheck`
      Expected: PASS
- [ ] **Step 5: Commit (kernel-performed — no agent runs this)**
      Message: `feat: read adapter logs, receipts and spent notes from BNB Chain`

---

### Task 1.3: Stall keys and the pairing code

**Files:**
- Create: `src/core/keys.ts`
- Test: `tests/keys.test.ts`

**Depends on:** Task 1.1
**Effort:** high
**Model tier:** top
**Provides:** `stallKeyring(seed: Uint8Array<ArrayBuffer>): UserKeyring`, `payAddressOf(keyring: UserKeyring): string`, `interface TillKeys { name: string; payAddress: string; publicKeys: UserPublicKeys; encryptionKey: Uint8Array<ArrayBuffer> }`, `tillKeys(name: string, payAddress: string, encryptionKeyHex: string): TillKeys`, `pairingCode(keyring: UserKeyring, name: string): string`, `readPairingCode(code: string): TillKeys`
**Requires:** `strip(h: string): string; hexToU8(h: string): Uint8Array<ArrayBuffer>; b64ToHex(b64: string): string`

- [ ] **Step 1: Write the failing test**
      `tests/keys.test.ts` (the seeds are test values)
      ```ts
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
      ```
- [ ] **Step 2: Run to confirm it fails**
      Run: `npx vitest run tests/keys.test.ts`
      Expected: FAIL — cannot find `../src/core/keys`
- [ ] **Step 3: Minimal implementation**
      `src/core/keys.ts`
      ```ts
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
      ```
- [ ] **Step 4: Run to confirm it passes**
      Run: `npx vitest run tests/keys.test.ts && npm run typecheck`
      Expected: PASS
- [ ] **Step 5: Commit (kernel-performed — no agent runs this)**
      Message: `feat: derive stall keys and pair a till with a read-only code`

---

### Task 1.4: Open a record and check it

**Files:**
- Create: `src/core/verify.ts`
- Test: `tests/fixtures.ts`
- Test: `tests/verify.test.ts`

**Depends on:** Task 1.1, Task 1.3
**Effort:** xhigh
**Model tier:** top
**Provides:** `type Check = { kind: "not-ours" } | { kind: "ignored"; reason: string } | { kind: "other-token"; commitment: string; token: string } | { kind: "payment"; commitment: string; amount: bigint; resource: EncodedResource }`, `checkRecord(keys: TillKeys, blobHex: string, tagHex?: string): Check`, `record(to: UserPublicKeys, o?: RecordOptions): { blob: `0x${string}`; tag: `0x${string}`; commitment: string } from tests/fixtures`
**Requires:** `BSC: pinned chain 56 constants from src/chain/bsc`, `strip(h: string): string; hexToU8(h: string): Uint8Array<ArrayBuffer>; b64ToHex(b64: string): string`, `interface TillKeys { name: string; payAddress: string; publicKeys: UserPublicKeys; encryptionKey: Uint8Array<ArrayBuffer> }`, `stallKeyring(seed: Uint8Array<ArrayBuffer>): UserKeyring`, `payAddressOf(keyring: UserKeyring): string`, `tillKeys(name: string, payAddress: string, encryptionKeyHex: string): TillKeys`

- [ ] **Step 1: Write the fixtures and the failing test**
      `tests/fixtures.ts`. The record layout is logic, label, quantity (16 bytes LE), value, ephemeral (1 byte), nonce,
      nullifier commitment, random seed, then the forwarder and token, each with a u64 LE length: 265 bytes.
      ```ts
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
      ```
      `tests/verify.test.ts`
      ```ts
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
      ```
- [ ] **Step 2: Run to confirm it fails**
      Run: `npx vitest run tests/verify.test.ts`
      Expected: FAIL — cannot find `../src/core/verify`
- [ ] **Step 3: Minimal implementation**
      `src/core/verify.ts`
      ```ts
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
      ```
- [ ] **Step 4: Run to confirm it passes**
      Run: `npx vitest run tests/verify.test.ts && npm run typecheck`
      Expected: PASS
- [ ] **Step 5: Commit (kernel-performed — no agent runs this)**
      Message: `feat: open a payment record and check it belongs to this stall`

---

### Task 1.5: Turn chain logs into confirmed payments

**Files:**
- Create: `src/core/scan.ts`
- Test: `tests/chainFixtures.ts`
- Test: `tests/scan.test.ts`

**Depends on:** Task 1.1, Task 1.2, Task 1.3, Task 1.4
**Effort:** high
**Model tier:** top
**Provides:** `interface Payment { txHash: string; blockNumber: number; amount: bigint }`, `interface Notice { txHash: string; reason: string }`, `interface ScanResult { payments: Payment[]; notices: Notice[]; pending: Log[]; seen: number }`, `inspectLogs(chain: Chain, keys: TillKeys, logs: Log[], announced: Set<string>): Promise<ScanResult>`, `scanRange(chain: Chain, keys: TillKeys, from: number, to: number, announced: Set<string>): Promise<ScanResult>`, `inspectTransaction(chain: Chain, keys: TillKeys, txHash: string, announced: Set<string>): Promise<ScanResult>`, `payloadLog(r, tx, block, index?) and receiptFor(tx, block, logs, commitments, logicRefs?) from tests/chainFixtures`
**Requires:** `BSC: pinned chain 56 constants from src/chain/bsc`, `interface Log { address: string; topics: string[]; data: string; transactionHash: string; blockNumber: string; logIndex: string }`, `interface Chain { blockNumber(): Promise<number>; payloadLogs(from: number, to: number): Promise<Log[]>; receipt(txHash: string): Promise<Receipt | null>; isSpent(nullifierHex: string): Promise<boolean> }`, `interface TillKeys { name: string; payAddress: string; publicKeys: UserPublicKeys; encryptionKey: Uint8Array<ArrayBuffer> }`, `checkRecord(keys: TillKeys, blobHex: string, tagHex?: string): Check`, `record(to: UserPublicKeys, o?: RecordOptions): { blob: `0x${string}`; tag: `0x${string}`; commitment: string } from tests/fixtures`

- [ ] **Step 1: Write the fixtures and the failing test**
      `tests/chainFixtures.ts`
      ```ts
      import { encodeAbiParameters } from "viem";
      import { BSC } from "../src/chain/bsc";
      import type { Log, Receipt } from "../src/chain/rpc";

      export function payloadLog(r: { blob: `0x${string}`; tag: `0x${string}` }, tx: string, block: number, index = 0): Log {
        return {
          address: BSC.protocolAdapter,
          topics: [BSC.resourcePayloadTopic, r.tag],
          data: encodeAbiParameters([{ type: "uint256" }, { type: "bytes" }], [0n, r.blob]),
          transactionHash: tx,
          blockNumber: `0x${block.toString(16)}`,
          logIndex: `0x${index.toString(16)}`,
        };
      }

      export function receiptFor(
        tx: string,
        block: number,
        logs: Log[],
        commitments: `0x${string}`[],
        logicRefs: `0x${string}`[] = commitments.map(() => `0x${BSC.transferLogicRef}` as const),
      ): Receipt {
        const data = encodeAbiParameters(
          [{ type: "bytes32" }, { type: "bytes32[]" }, { type: "bytes32[]" }, { type: "bytes32[]" }, { type: "bytes32[]" }],
          [`0x${"00".repeat(32)}`, [], [], commitments, logicRefs],
        );
        const action: Log = {
          address: BSC.protocolAdapter,
          topics: [BSC.actionExecutedTopic],
          data,
          transactionHash: tx,
          blockNumber: `0x${block.toString(16)}`,
          logIndex: "0x63",
        };
        return { status: "0x1", logs: [...logs, action], blockNumber: action.blockNumber, transactionHash: tx };
      }
      ```
      `tests/scan.test.ts`
      ```ts
      import { extractUserPublicKeys } from "@anomaorg/anoma-app-sdk";
      import { describe, expect, it } from "vitest";
      import { toHex } from "viem";
      import type { Chain, Log, Receipt } from "../src/chain/rpc";
      import { payAddressOf, stallKeyring, tillKeys } from "../src/core/keys";
      import { inspectLogs, inspectTransaction } from "../src/core/scan";
      import { payloadLog, receiptFor } from "./chainFixtures";
      import { record } from "./fixtures";

      const stall = stallKeyring(new Uint8Array(32).fill(1));
      const keys = tillKeys("t", payAddressOf(stall), toHex(stall.encryptionKeyPair.privateKey));
      const me = extractUserPublicKeys(stall);
      const TX = `0x${"aa".repeat(32)}`;

      const chainWith = (receipt: Receipt | null): Chain => ({
        blockNumber: async () => 100,
        payloadLogs: async () => [],
        receipt: async () => receipt,
        isSpent: async () => false,
      });

      describe("scan", () => {
        const a = record(me, { nonce: "01".repeat(32) });
        const b = record(me, { nonce: "02".repeat(32), quantity: 5n * 10n ** 17n });
        const logs: Log[] = [payloadLog(a, TX, 90, 0), payloadLog(b, TX, 90, 1)];
        const good = receiptFor(TX, 90, logs, [a.tag, b.tag]);

        it("adds the records of one transaction and announces it once", async () => {
          const announced = new Set<string>();
          const first = await inspectLogs(chainWith(good), keys, logs, announced);
          expect(first.payments).toEqual([{ txHash: TX, blockNumber: 90, amount: 15n * 10n ** 17n }]);
          expect((await inspectLogs(chainWith(good), keys, logs, announced)).payments).toEqual([]);
        });

        it("keeps a record pending until the receipt arrives", async () => {
          const out = await inspectLogs(chainWith(null), keys, logs, new Set());
          expect(out.payments).toEqual([]);
          expect(out.pending).toHaveLength(2);
        });

        it.each([
          ["the commitment is not in ActionExecuted", receiptFor(TX, 90, logs, [])],
          ["the logic is different", receiptFor(TX, 90, logs, [a.tag, b.tag], [`0x${"11".repeat(32)}`, `0x${"11".repeat(32)}`])],
          ["another contract emitted the event", { ...good, logs: good.logs.map((l) => ({ ...l, address: "0x" + "12".repeat(20) })) }],
          ["the transaction failed", { ...good, status: "0x0" }],
        ])("says nothing when %s", async (_, receipt) => {
          const out = await inspectLogs(chainWith(receipt), keys, logs, new Set());
          expect(out.payments).toEqual([]);
          expect(out.notices[0]!.reason).toMatch(/does not confirm/);
        });

        it("skips logs from another address", async () => {
          const forged = logs.map((l) => ({ ...l, address: "0x" + "12".repeat(20) }));
          expect((await inspectLogs(chainWith(good), keys, forged, new Set())).seen).toBe(0);
        });

        it("replays a transaction by hash", async () => {
          const out = await inspectTransaction(chainWith(good), keys, TX, new Set());
          expect(out.payments[0]!.amount).toBe(15n * 10n ** 17n);
        });
      });
      ```
- [ ] **Step 2: Run to confirm it fails**
      Run: `npx vitest run tests/scan.test.ts`
      Expected: FAIL — cannot find `../src/core/scan`
- [ ] **Step 3: Minimal implementation**
      `src/core/scan.ts`
      ```ts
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
      ```
- [ ] **Step 4: Run to confirm it passes**
      Run: `npx vitest run tests/scan.test.ts && npm run typecheck`
      Expected: PASS
- [ ] **Step 5: Commit (kernel-performed — no agent runs this)**
      Message: `feat: confirm payments against a second RPC before reporting them`

---

### Task 1.6: AnomaPay backend and indexer clients

**Files:**
- Create: `src/anomapay/backend.ts`
- Create: `src/anomapay/indexer.ts`
- Test: `tests/anomapay.test.ts`
- Test: `tests/rawConfig.ts`

**Depends on:** Task 1.1
**Effort:** high
**Model tier:** top
**Provides:** `bscChainConfig(fetcher?: typeof fetch): Promise<SupportedChainConfig>`, `toChainConfig(raw: RawChainConfig): SupportedChainConfig`, `wire(parameters: Parameters): unknown`, `estimateFee(parameters: Parameters, fetcher?: typeof fetch): Promise<bigint>`, `submitTransaction(parameters: Parameters, fetcher?: typeof fetch): Promise<string>`, `transactionResult(requestId: string, fetcher?: typeof fetch): Promise<{ status: string; transactionHash?: string; error?: string }>`, `indexerRecords(discovery: { privateKey: Uint8Array; publicKey: Uint8Array }, fetcher?: typeof fetch): Promise<EncryptedResource[]>`
**Requires:** `BSC: pinned chain 56 constants from src/chain/bsc`, `strip(h: string): string; hexToU8(h: string): Uint8Array<ArrayBuffer>; b64ToHex(b64: string): string`

- [ ] **Step 1: Write the failing test**
      `tests/anomapay.test.ts`
      ```ts
      import type { Parameters } from "@anomaorg/anoma-app-sdk";
      import { describe, expect, it } from "vitest";
      import { bscChainConfig, estimateFee, wire } from "../src/anomapay/backend";
      import { indexerRecords } from "../src/anomapay/indexer";
      import { rawConfig } from "./rawConfig";

      const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
      const params = {
        resources: [{ created: { resource: { isEphemeral: false, logicRef: "a", quantity: 5n }, witnessData: { x: 1 } } }],
      } as unknown as Parameters;

      describe("AnomaPay clients", () => {
        it("sends resource keys in snake case and amounts as strings", () => {
          expect(JSON.parse(JSON.stringify(wire(params)))).toEqual({
            resources: [{ created: { witnessData: { x: 1 }, resource: { is_ephemeral: false, logic_ref: "a", quantity: "5" } } }],
          });
        });

        it("takes the larger of the two fees", async () => {
          const fetcher = (async () => reply({ baseFee: "7", percentageFee: "3" })) as unknown as typeof fetch;
          expect(await estimateFee(params, fetcher)).toBe(7n);
        });

        it("maps the live configuration", async () => {
          const fetcher = (async () => reply({ configurations: [rawConfig] })) as unknown as typeof fetch;
          const chain = await bscChainConfig(fetcher);
          expect(chain.network).toBe("bsc");
          expect(chain.tokens[0]!.network).toBe("bsc");
          expect(chain.feePublicKeys.encryptionPublicKey).toHaveLength(33);
        });

        it("refuses a configuration that no longer matches the pinned values", async () => {
          const changed = { ...rawConfig, transferLogicVerifyingKey: "00".repeat(32) };
          const fetcher = (async () => reply({ configurations: [changed] })) as unknown as typeof fetch;
          await expect(bscChainConfig(fetcher)).rejects.toThrow(/AnomaPay changed/);
        });

        it("names a region block", async () => {
          const fetcher = (async () => reply({}, 451)) as unknown as typeof fetch;
          await expect(bscChainConfig(fetcher)).rejects.toThrow(/not available from this network/);
        });

        it("registers an unknown discovery key, then reads BNB records", async () => {
          const seen: string[] = [];
          const fetcher = (async (url: string, init?: RequestInit) => {
            seen.push(`${init?.method ?? "GET"} ${new URL(url).pathname}`);
            if (url.endsWith("/add_key")) return reply({});
            if (seen.length === 1) return reply({ error: "unknown" }, 401);
            return reply({
              resources: [
                { chain: 56, resources: [{ transaction_hash: "0x1", transaction_timestamp: 5, resource_payload: { blob: "abcd" } }] },
                { chain: 1, resources: [{ transaction_hash: "0x2", transaction_timestamp: 5, resource_payload: { blob: "ff" } }] },
              ],
            });
          }) as unknown as typeof fetch;
          const out = await indexerRecords({ privateKey: new Uint8Array(32), publicKey: new Uint8Array(33) }, fetcher);
          expect(seen).toEqual(["GET /tags", "POST /add_key", "GET /tags"]);
          expect(out).toEqual([{ payload: "0xabcd", transactionHash: "0x1", transactionTimestamp: 5, chainId: 56 }]);
        });
      });
      ```
      `tests/rawConfig.ts` (public values from `GET /configuration/all` on 2026-12-26)
      ```ts
      export const rawConfig = {
        chain: "bsc",
        chainId: 56,
        enabled: true,
        testnet: false,
        protocolAdapterAddress: "0x96F77C57a9fD3C3bD9fa249dEd3D81335BFD053b",
        transferLogicVerifyingKey: "bcab4a348e091a47923a602d09d79077ff8a31f227355c9acdf628b6900db9f3",
        forwarderAddress: "0x4902fdf89caa9f5957892367fe6ef2fa65daa607",
        genericCallForwarderAddress: "0xd6809e7fee86a353986ddda268d081559b722bcc",
        genericCallLogicVerifyingKey: "3f3c5332e8a24ab34a30884f6761e1cb4eca8293f991e5a3a141b8e5a3ccf09f",
        percentageFee: 0,
        feeDiscoveryPk: "02fd2a878febe36d6f57169e690bcaf8a928c677e41c6e6217a605d6a4b89a960d",
        feeEncryptionPk: "023b99eaf171f57ff084294bdaf344b38b432a33b3e1398d750b3ce37ff3f269dd",
        feeAuthorityPk: "03686d8de6a67b1a968341f0905262a14390ed15fe3cd162ceb81b3d4fdf47fd5c",
        feeNullifierKeyCommitment: "74df491f5ab2a755887cb75e4c6d6562d237bd13a9ae72f9539e6cd290de994b",
        tokens: [
          { symbol: "USDT", name: "Tether USD", decimals: 18, address: "0x55d398326f99059ff775485246999027b3197955", feeEnabled: true },
        ],
      };
      ```
- [ ] **Step 2: Run to confirm it fails**
      Run: `npx vitest run tests/anomapay.test.ts`
      Expected: FAIL — cannot find `../src/anomapay/backend`
- [ ] **Step 3: Minimal implementation**
      `src/anomapay/backend.ts`
      ```ts
      import type { Parameters, SupportedChainConfig } from "@anomaorg/anoma-app-sdk";
      import { BSC } from "../chain/bsc";
      import { hexToU8 } from "../util/hex";

      export interface RawChainConfig {
        chain: string;
        chainId: number;
        enabled: boolean;
        testnet: boolean;
        protocolAdapterAddress: string;
        transferLogicVerifyingKey: string;
        forwarderAddress: string;
        genericCallForwarderAddress: string;
        genericCallLogicVerifyingKey: string;
        percentageFee: number;
        feeDiscoveryPk: string;
        feeEncryptionPk: string;
        feeAuthorityPk: string;
        feeNullifierKeyCommitment: string;
        tokens: { symbol: string; name: string; decimals: number; address: string; feeEnabled: boolean }[];
      }

      async function request<T>(fetcher: typeof fetch, path: string, body?: unknown): Promise<T> {
        const init: RequestInit =
          body === undefined
            ? { method: "GET" }
            : {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify(body, (_, v) => (typeof v === "bigint" ? v.toString() : v)),
              };
        const res = await fetcher(`${BSC.backend}${path}`, init);
        if (res.status === 451) throw new Error("AnomaPay is not available from this network");
        const json = (await res.json().catch(() => ({}))) as { error?: unknown; message?: unknown };
        if (!res.ok) throw new Error(`AnomaPay ${path}: ${res.status} ${String(json.error ?? json.message ?? "")}`);
        return json as T;
      }

      export function toChainConfig(raw: RawChainConfig): SupportedChainConfig {
        const address = (a: string) => a as `0x${string}`;
        return {
          chainId: raw.chainId,
          enabled: raw.enabled,
          testnet: raw.testnet,
          network: raw.chain,
          protocolAdapterAddress: address(raw.protocolAdapterAddress),
          forwarderAddress: address(raw.forwarderAddress),
          transferLogicVerifyingKey: raw.transferLogicVerifyingKey,
          genericCallForwarderAddress: address(raw.genericCallForwarderAddress),
          genericCallLogicVerifyingKey: raw.genericCallLogicVerifyingKey,
          percentageFee: raw.percentageFee,
          baseFee: 0,
          resourceFee: 0,
          tokens: raw.tokens.map((t) => ({ ...t, address: address(t.address), network: raw.chain })),
          feePublicKeys: {
            authorityPublicKey: hexToU8(raw.feeAuthorityPk),
            discoveryPublicKey: hexToU8(raw.feeDiscoveryPk),
            encryptionPublicKey: hexToU8(raw.feeEncryptionPk),
            nullifierKeyCommitment: hexToU8(raw.feeNullifierKeyCommitment),
          },
        };
      }

      export async function bscChainConfig(fetcher: typeof fetch = (i, o) => fetch(i, o)): Promise<SupportedChainConfig> {
        const { configurations } = await request<{ configurations: RawChainConfig[] }>(fetcher, "/configuration/all");
        const raw = configurations.find((c) => c.chainId === BSC.chainId && c.enabled);
        const same = (a: string, b: string) => a.toLowerCase() === b;
        if (
          !raw ||
          !same(raw.protocolAdapterAddress, BSC.protocolAdapter) ||
          !same(raw.forwarderAddress, BSC.forwarder) ||
          !same(raw.transferLogicVerifyingKey, BSC.transferLogicRef) ||
          !raw.tokens.some((t) => same(t.address, BSC.usdt))
        ) {
          throw new Error("AnomaPay changed. This till needs an update.");
        }
        return toChainConfig(raw);
      }

      const snake = (key: string) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

      /** The request body the official app sends: resource fields in snake case, everything else unchanged. */
      export function wire(parameters: Parameters): unknown {
        const part = ({ resource, ...rest }: { resource: object }) => ({
          ...rest,
          resource: Object.fromEntries(
            Object.entries(resource).map(([k, v]) => [snake(k), typeof v === "bigint" ? v.toString() : v]),
          ),
        });
        return {
          resources: parameters.resources.map((e) =>
            "consumed" in e ? { consumed: part(e.consumed) } : { created: part(e.created) },
          ),
        };
      }

      export async function estimateFee(parameters: Parameters, fetcher: typeof fetch = (i, o) => fetch(i, o)) {
        const fee = await request<{ baseFee: string; percentageFee: string }>(
          fetcher,
          `/transactions/${BSC.network}/estimate-fee`,
          { feeToken: BSC.usdt, transaction: wire(parameters) },
        );
        const base = BigInt(fee.baseFee);
        const percentage = BigInt(fee.percentageFee);
        return base > percentage ? base : percentage;
      }

      export async function submitTransaction(parameters: Parameters, fetcher: typeof fetch = (i, o) => fetch(i, o)) {
        const out = await request<{ requestId: string }>(fetcher, `/transactions/${BSC.network}`, wire(parameters));
        return out.requestId;
      }

      export function transactionResult(requestId: string, fetcher: typeof fetch = (i, o) => fetch(i, o)) {
        return request<{ status: string; transactionHash?: string; error?: string }>(fetcher, `/transactions/${requestId}`);
      }
      ```
      `src/anomapay/indexer.ts`
      ```ts
      import type { EncryptedResource } from "@anomaorg/anoma-app-sdk";
      import { toHex } from "viem";
      import { BSC } from "../chain/bsc";
      import { strip } from "../util/hex";

      interface TagsBody {
        resources: {
          chain: number;
          resources: { transaction_hash: string; transaction_timestamp: number; resource_payload: { blob: string } }[];
        }[];
      }

      /** Registering hands AnomaPay's indexer the discovery key, as the official app does for every user. */
      export async function indexerRecords(
        discovery: { privateKey: Uint8Array; publicKey: Uint8Array },
        fetcher: typeof fetch = (i, o) => fetch(i, o),
      ): Promise<EncryptedResource[]> {
        const headers = { "x-discovery-key": toHex(discovery.privateKey) };
        let res = await fetcher(`${BSC.indexer}/tags`, { headers });
        if (res.status === 401 || res.status === 404) {
          const added = await fetcher(`${BSC.indexer}/add_key`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ public_key: toHex(discovery.publicKey), secret_key: toHex(discovery.privateKey) }),
          });
          if (!added.ok) throw new Error(`AnomaPay indexer would not register the key: ${added.status}`);
          res = await fetcher(`${BSC.indexer}/tags`, { headers });
        }
        if (!res.ok) throw new Error(`AnomaPay indexer: ${res.status}`);
        const body = (await res.json()) as TagsBody;
        return body.resources
          .filter((c) => c.chain === BSC.chainId)
          .flatMap((c) =>
            c.resources.map((r) => ({
              payload: `0x${strip(r.resource_payload.blob)}` as `0x${string}`,
              transactionHash: r.transaction_hash,
              transactionTimestamp: r.transaction_timestamp,
              chainId: c.chain,
            })),
          );
      }
      ```
- [ ] **Step 4: Run to confirm it passes**
      Run: `npx vitest run tests/anomapay.test.ts && npm run typecheck`
      Expected: PASS
- [ ] **Step 5: Commit (kernel-performed — no agent runs this)**
      Message: `feat: add small clients for the AnomaPay backend and indexer`

---

### Task 1.7: Scripts to create the test stall and watch for its payment

**Files:**
- Create: `scripts/spike/files.ts`
- Create: `scripts/spike/keys.ts`
- Create: `scripts/spike/watch.ts`
- Create: `scripts/spike/checkEvidence.mjs`
- Test: `tests/spikeFiles.test.ts`

**Depends on:** Task 1.1, Task 1.2, Task 1.3, Task 1.5, Task 1.6
**Effort:** medium
**Model tier:** top
**Provides:** `loadSeed(path?: string): Uint8Array<ArrayBuffer>`, `createSeed(path?: string): Uint8Array<ArrayBuffer>`, `addEvidence(key: string, value: object, path?: string): void`, `node scripts/spike/checkEvidence.mjs received|done prints PASS`
**Requires:** `BSC: pinned chain 56 constants from src/chain/bsc`, `stallKeyring(seed: Uint8Array<ArrayBuffer>): UserKeyring`, `payAddressOf(keyring: UserKeyring): string`, `tillKeys(name: string, payAddress: string, encryptionKeyHex: string): TillKeys`, `inspectTransaction(chain: Chain, keys: TillKeys, txHash: string, announced: Set<string>): Promise<ScanResult>`, `createChain(fetcher?: typeof fetch): Chain`, `scanRange(chain: Chain, keys: TillKeys, from: number, to: number, announced: Set<string>): Promise<ScanResult>`, `indexerRecords(discovery: { privateKey: Uint8Array; publicKey: Uint8Array }, fetcher?: typeof fetch): Promise<EncryptedResource[]>`

- [ ] **Step 1: Write the failing test**
      `tests/spikeFiles.test.ts`
      ```ts
      import { mkdtempSync, readFileSync, statSync } from "node:fs";
      import { tmpdir } from "node:os";
      import { join } from "node:path";
      import { describe, expect, it } from "vitest";
      import { addEvidence, createSeed, loadSeed } from "../scripts/spike/files";

      const dir = mkdtempSync(join(tmpdir(), "tillbell-"));

      describe("spike files", () => {
        it("creates a private seed file once and reads it back", () => {
          const path = join(dir, "s", "stall.json");
          const seed = createSeed(path);
          expect(createSeed(path)).toEqual(seed);
          expect(loadSeed(path)).toEqual(seed);
          expect(statSync(path).mode & 0o777).toBe(0o600);
        });

        it("merges evidence", () => {
          const path = join(dir, "e", "check.json");
          addEvidence("received", { ok: true }, path);
          addEvidence("cashout", { ok: true }, path);
          expect(Object.keys(JSON.parse(readFileSync(path, "utf8")))).toEqual(["received", "cashout"]);
        });
      });
      ```
- [ ] **Step 2: Run to confirm it fails**
      Run: `npx vitest run tests/spikeFiles.test.ts`
      Expected: FAIL — cannot find `../scripts/spike/files`
- [ ] **Step 3: Minimal implementation**
      `scripts/spike/files.ts`
      ```ts
      import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
      import { dirname } from "node:path";
      import { hexToU8 } from "../../src/util/hex";

      const SEED = ".spike/stall.json";
      const EVIDENCE = "docs/evidence/payment-check.json";

      export function loadSeed(path = SEED): Uint8Array<ArrayBuffer> {
        return hexToU8((JSON.parse(readFileSync(path, "utf8")) as { seed: string }).seed);
      }

      /** The seed controls real money: owner-only file, gitignored, never printed. */
      export function createSeed(path = SEED): Uint8Array<ArrayBuffer> {
        if (!existsSync(path)) {
          mkdirSync(dirname(path), { recursive: true });
          const seed = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("hex");
          writeFileSync(path, JSON.stringify({ seed }), { mode: 0o600 });
        }
        return loadSeed(path);
      }

      export function addEvidence(key: string, value: object, path = EVIDENCE): void {
        const all = existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as Record<string, object>) : {};
        all[key] = value;
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, `${JSON.stringify(all, (_, v) => (typeof v === "bigint" ? v.toString() : v), 2)}\n`);
      }
      ```
      `scripts/spike/keys.ts`
      ```ts
      import "../nodeWasm";
      import { initSdk } from "@anomaorg/anoma-app-sdk";
      import { BSC } from "../../src/chain/bsc";
      import { payAddressOf, stallKeyring } from "../../src/core/keys";
      import { createSeed } from "./files";

      await initSdk();
      const address = payAddressOf(stallKeyring(createSeed()));
      console.log(`Test stall Pay Address:\n${address}\n\nSend link:\n${BSC.appSendUrl}${address}`);
      ```
      `scripts/spike/watch.ts`
      ```ts
      import "../nodeWasm";
      import { initSdk } from "@anomaorg/anoma-app-sdk";
      import { toHex } from "viem";
      import { indexerRecords } from "../../src/anomapay/indexer";
      import { createChain } from "../../src/chain/rpc";
      import { payAddressOf, stallKeyring, tillKeys } from "../../src/core/keys";
      import { inspectTransaction, scanRange } from "../../src/core/scan";
      import { addEvidence, loadSeed } from "./files";

      await initSdk();
      const keyring = stallKeyring(loadSeed());
      const keys = tillKeys("spike", payAddressOf(keyring), toHex(keyring.encryptionKeyPair.privateKey));
      const chain = createChain();
      const viaIndexer = process.argv.includes("--indexer");
      const announced = new Set<string>();
      const triedHashes = new Set<string>();
      let from = (await chain.blockNumber()) - 100;
      let records = 0;
      console.log(`Watching ${viaIndexer ? "AnomaPay's indexer" : "BNB Chain"}. Send the payment now. Ctrl+C to stop.`);

      for (;;) {
        const results = [];
        try {
          if (viaIndexer) {
            for (const r of await indexerRecords(keyring.discoveryKeyPair)) {
              if (triedHashes.has(r.transactionHash)) continue;
              const result = await inspectTransaction(chain, keys, r.transactionHash, announced);
              if (result.pending.length === 0) triedHashes.add(r.transactionHash);
              results.push(result);
            }
          } else {
            const head = (await chain.blockNumber()) - 3;
            if (head >= from) {
              const result = await scanRange(chain, keys, from, head, announced);
              results.push(result);
              from = result.pending.length ? Math.min(...result.pending.map((l) => Number(l.blockNumber))) : head + 1;
            }
          }
        } catch (error) {
          console.log("retrying:", error instanceof Error ? error.message : error);
        }
        for (const result of results) {
          records += result.seen;
          for (const n of result.notices) console.log(`IGNORED ${n.txHash}: ${n.reason}`);
          const payment = result.payments[0];
          if (payment) {
            console.log(`PASS record opened with the encryption key only
      PASS lasting record, transfer logic, spendable by this stall, amount ${payment.amount}
      PASS commitment equals the on-chain tag and is in ActionExecuted (second RPC)
      PASS token is USDT
      Transaction ${payment.txHash} in block ${payment.blockNumber}`);
            addEvidence("received", { ok: true, ...payment, source: viaIndexer ? "indexer" : "chain", seenAt: new Date().toISOString() });
            process.exit(0);
          }
        }
        process.stdout.write(`\r${records} payment records seen, none for this stall yet   `);
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
      ```
      `scripts/spike/checkEvidence.mjs`
      ```js
      import { readFileSync } from "node:fs";

      const need = { received: ["received"], done: ["received", "wrongSignatureRefused", "cashout", "explorer"] }[process.argv[2]];
      const evidence = JSON.parse(readFileSync("docs/evidence/payment-check.json", "utf8"));
      const missing = (need ?? ["a known stage"]).filter((key) => evidence[key]?.ok !== true);
      console.log(missing.length === 0 ? "PASS" : `FAIL: missing ${missing.join(", ")}`);
      process.exit(missing.length === 0 ? 0 : 1);
      ```
- [ ] **Step 4: Run to confirm it passes**
      Run: `npx vitest run tests/spikeFiles.test.ts && npm run typecheck`
      Expected: PASS
- [ ] **Step 5: Commit (kernel-performed — no agent runs this)**
      Message: `feat: add scripts that create a test stall and watch for its payment`

---

### Task 1.8: HUMAN — receive a real payment

**Files:**
- Create: `docs/evidence/payment-check.json`

**Depends on:** Task 1.7
**Effort:** medium
**Model tier:** top
**Provides:** `docs/evidence/payment-check.json with received.ok`
**Requires:** `node scripts/spike/checkEvidence.mjs received|done prints PASS`

This task moves real money. **Only the builder runs it.** An agent may read the output and explain it, never send,
deposit, sign in or approve.

- [ ] **Step 1: Prepare the money**
      A new wallet on BNB Smart Chain mainnet (chain id 56), used for nothing else, holding **5 USDT**
      (`0x55d398326f99059ff775485246999027b3197955`) and **0.002 BNB**.
- [ ] **Step 2: Create the test stall**
      Run: `npm run spike:keys`
      Expected: a 184-character Pay Address and a send link. Keep `.spike/stall.json`: it controls the money sent here.
- [ ] **Step 3: Deposit**
      At `https://anomapay.app`, sign up with that wallet and deposit **3 USDT**. Note what gas and fee were shown.
- [ ] **Step 4: Start watching**
      Run: `npm run spike:watch`
      Expected: "Watching BNB Chain. Send the payment now."
- [ ] **Step 5: Pay the stall**
      Open the send link from step 2, send **1 USDT**, and note: did the address pre-fill, what fee was shown, and the
      time from tapping send to "PASS" in the terminal.
- [ ] **Step 6: If nothing opens after 5 minutes although the app says sent**
      Run: `npm run spike:watch -- --indexer`
      This gives AnomaPay's indexer the test stall's discovery key. If it passes where the chain watch did not, record
      it: spec §9.3 F2 applies and the till plan must be revised before it is built. For any other failure see §9.3.
- [ ] **Step 7: Confirm the evidence**
      Run: `node scripts/spike/checkEvidence.mjs received`
      Expected: PASS
- [ ] **Step 8: Commit (kernel-performed — no agent runs this)**
      Message: `docs: record the first real payment matched on-chain`

---

### Task 1.9: Cash out

**Files:**
- Create: `src/owner/notes.ts`
- Create: `src/owner/cashout.ts`
- Create: `scripts/spike/cashout.ts`
- Create: `scripts/spike/spendWithTillKeys.ts`
- Test: `tests/cashout.test.ts`

**Depends on:** Task 1.2, Task 1.3, Task 1.4, Task 1.6, Task 1.7
**Effort:** xhigh
**Model tier:** top
**Provides:** `interface Note { resource: AppResource; nullifier: string; amount: bigint }`, `spendableNotes(keyring: UserKeyring, records: { payload: string }[], isSpent: (nullifier: string) => Promise<boolean>): Promise<Note[]>`, `type Destination = { kind: "anomapay"; keys: UserPublicKeys } | { kind: "evm"; address: `0x${string}` }`, `parseDestination(text: string): Destination`, `interface CashOutPlan { total: bigint; fee: bigint; amount: bigint; notes: number; remaining: number; parameters: Parameters }`, `planCashOut(input: { keyring: UserKeyring; notes: Note[]; destination: Destination; chain: SupportedChainConfig; estimate: (p: Parameters) => Promise<bigint>; signingKey?: Uint8Array<ArrayBuffer> }): Promise<CashOutPlan>`, `sendCashOut(plan: CashOutPlan, io?: { submit; result; wait }): Promise<string>`
**Requires:** `checkRecord(keys: TillKeys, blobHex: string, tagHex?: string): Check`, `stallKeyring(seed: Uint8Array<ArrayBuffer>): UserKeyring`, `payAddressOf(keyring: UserKeyring): string`, `tillKeys(name: string, payAddress: string, encryptionKeyHex: string): TillKeys`, `bscChainConfig(fetcher?: typeof fetch): Promise<SupportedChainConfig>`, `toChainConfig(raw: RawChainConfig): SupportedChainConfig`, `estimateFee(parameters: Parameters, fetcher?: typeof fetch): Promise<bigint>`, `submitTransaction(parameters: Parameters, fetcher?: typeof fetch): Promise<string>`, `transactionResult(requestId: string, fetcher?: typeof fetch): Promise<{ status: string; transactionHash?: string; error?: string }>`, `indexerRecords(discovery: { privateKey: Uint8Array; publicKey: Uint8Array }, fetcher?: typeof fetch): Promise<EncryptedResource[]>`, `createChain(fetcher?: typeof fetch): Chain`, `loadSeed(path?: string): Uint8Array<ArrayBuffer>`, `addEvidence(key: string, value: object, path?: string): void`, `record(to: UserPublicKeys, o?: RecordOptions): { blob: `0x${string}`; tag: `0x${string}`; commitment: string } from tests/fixtures`

- [ ] **Step 1: Write the failing test**
      `tests/cashout.test.ts` (imports `rawConfig` from `tests/rawConfig.ts`, created in Task 1.6)
      ```ts
      import { extractUserPublicKeys } from "@anomaorg/anoma-app-sdk";
      import { describe, expect, it } from "vitest";
      import { toChainConfig } from "../src/anomapay/backend";
      import { payAddressOf, stallKeyring } from "../src/core/keys";
      import { parseDestination, planCashOut, sendCashOut } from "../src/owner/cashout";
      import { spendableNotes } from "../src/owner/notes";
      import { record } from "./fixtures";
      import { rawConfig } from "./rawConfig";

      const stall = stallKeyring(new Uint8Array(32).fill(1));
      const me = extractUserPublicKeys(stall);
      const chain = toChainConfig(rawConfig);
      const E = 10n ** 18n;
      const records = (n: number) =>
        Array.from({ length: n }, (_, i) => ({ payload: record(me, { nonce: (i + 1).toString(16).padStart(64, "0") }).blob }));
      const unspent = async () => false;
      const destination = parseDestination("0x000000000000000000000000000000000000dEaD");

      describe("cash out", () => {
        it("keeps unspent notes of this stall once", async () => {
          const two = records(2);
          expect(await spendableNotes(stall, [...two, ...two], unspent)).toHaveLength(2);
          expect(await spendableNotes(stall, two, async () => true)).toHaveLength(0);
        });

        it("sends the whole total, so no change returns to the stall", async () => {
          const notes = await spendableNotes(stall, records(3), unspent);
          const plan = await planCashOut({ keyring: stall, notes, destination, chain, estimate: async () => E / 100n });
          expect(plan).toMatchObject({ total: 3n * E, fee: E / 100n, amount: 3n * E - E / 100n, notes: 3, remaining: 0 });
          expect(plan.parameters.resources.filter((r) => "consumed" in r)).toHaveLength(3);
          expect(plan.parameters.resources.filter((r) => "created" in r)).toHaveLength(2);
        });

        it("takes eight notes at a time", async () => {
          const notes = await spendableNotes(stall, records(11), unspent);
          const plan = await planCashOut({ keyring: stall, notes, destination, chain, estimate: async () => 0n });
          expect(plan).toMatchObject({ notes: 8, remaining: 3, fee: 0n });
        });

        it("refuses a fee above half the total and an empty stall", async () => {
          const notes = await spendableNotes(stall, records(1), unspent);
          await expect(planCashOut({ keyring: stall, notes, destination, chain, estimate: async () => E })).rejects.toThrow(/more than half/);
          await expect(planCashOut({ keyring: stall, notes: [], destination, chain, estimate: async () => 0n })).rejects.toThrow(/Nothing to cash out/);
        });

        it("reads both kinds of destination", () => {
          expect(parseDestination(payAddressOf(stall)).kind).toBe("anomapay");
          expect(destination.kind).toBe("evm");
          expect(() => parseDestination("nope")).toThrow(/Pay Address or an EVM address/);
        });

        it("waits for the result and reports a failure", async () => {
          const plan = { parameters: { resources: [] } } as never;
          const wait = async () => {};
          let polls = 0;
          const ok = await sendCashOut(plan, {
            submit: async () => "id",
            result: async () => (++polls < 3 ? { status: "proving" } : { status: "completed", transactionHash: "0xfeed" }),
            wait,
          });
          expect(ok).toBe("0xfeed");
          await expect(
            sendCashOut(plan, { submit: async () => "id", result: async () => ({ status: "failed", error: "bad signature" }), wait }),
          ).rejects.toThrow(/bad signature/);
        });
      });
      ```
- [ ] **Step 2: Run to confirm it fails**
      Run: `npx vitest run tests/cashout.test.ts`
      Expected: FAIL — cannot find `../src/owner/cashout`
- [ ] **Step 3: Minimal implementation**
      `src/owner/notes.ts`
      ```ts
      import { NullifierKey, Resource, type AppResource, type UserKeyring } from "@anomaorg/anoma-app-sdk";
      import { toHex } from "viem";
      import { BSC } from "../chain/bsc";
      import { payAddressOf, tillKeys } from "../core/keys";
      import { checkRecord } from "../core/verify";

      export interface Note { resource: AppResource; nullifier: string; amount: bigint }

      export async function spendableNotes(
        keyring: UserKeyring,
        records: { payload: string }[],
        isSpent: (nullifier: string) => Promise<boolean>,
      ): Promise<Note[]> {
        const keys = tillKeys("owner", payAddressOf(keyring), toHex(keyring.encryptionKeyPair.privateKey));
        const nullifierKey = new NullifierKey(keyring.nullifierKeyPair.nk);
        const seen = new Set<string>();
        const notes: Note[] = [];
        for (const { payload } of records) {
          const check = checkRecord(keys, payload);
          if (check.kind !== "payment" || seen.has(check.commitment)) continue;
          seen.add(check.commitment);
          const nullifier = Resource.decode(check.resource).nullifier(nullifierKey).toHex();
          if (await isSpent(nullifier)) continue;
          notes.push({
            nullifier,
            amount: check.amount,
            resource: {
              ...check.resource,
              chainId: BSC.chainId,
              network: BSC.network,
              erc20TokenAddress: BSC.usdt,
              forwarder: BSC.forwarder,
            },
          });
        }
        return notes;
      }
      ```
      `src/owner/cashout.ts`
      ```ts
      import {
        ParametersDraftResolver,
        PayloadBuilder,
        TransferBuilder,
        decodePayAddress,
        extractUserPublicKeys,
        isValidPayAddress,
        type Parameters,
        type SupportedChainConfig,
        type UserKeyring,
        type UserPublicKeys,
      } from "@anomaorg/anoma-app-sdk";
      import { formatUnits, isAddress } from "viem";
      import { submitTransaction, transactionResult } from "../anomapay/backend";
      import { BSC } from "../chain/bsc";
      import type { Note } from "./notes";

      /** Each note adds about 20 seconds of proving. */
      const MAX_NOTES = 8;

      export type Destination =
        | { kind: "anomapay"; keys: UserPublicKeys }
        | { kind: "evm"; address: `0x${string}` };

      export interface CashOutPlan {
        total: bigint;
        fee: bigint;
        amount: bigint;
        notes: number;
        remaining: number;
        parameters: Parameters;
      }

      export function parseDestination(text: string): Destination {
        const value = text.trim();
        if (isValidPayAddress(value)) return { kind: "anomapay", keys: decodePayAddress(value) };
        if (isAddress(value)) return { kind: "evm", address: value };
        throw new Error("Enter a Pay Address or an EVM address");
      }

      export async function planCashOut(input: {
        keyring: UserKeyring;
        notes: Note[];
        destination: Destination;
        chain: SupportedChainConfig;
        estimate: (p: Parameters) => Promise<bigint>;
        signingKey?: Uint8Array<ArrayBuffer>;
      }): Promise<CashOutPlan> {
        const { keyring, destination, chain } = input;
        const picked = [...input.notes].sort((a, b) => (a.amount > b.amount ? -1 : 1)).slice(0, MAX_NOTES);
        if (picked.length === 0) throw new Error("Nothing to cash out");
        const total = picked.reduce((sum, n) => sum + n.amount, 0n);
        const token = chain.tokens.find((t) => t.address.toLowerCase() === BSC.usdt);
        if (!token) throw new Error("AnomaPay no longer lists USDT");
        const builder = await TransferBuilder.init(chain.transferLogicVerifyingKey);

        const build = (fee: bigint): Parameters => {
          const resolver = new ParametersDraftResolver(builder, extractUserPublicKeys(keyring), keyring.nullifierKeyPair.nk, chain);
          const quantity = total - fee;
          resolver.addReceiver(
            destination.kind === "evm"
              ? { type: "EvmAddress", address: destination.address, quantity, token }
              : { type: "AnomaAddress", userPublicKeys: destination.keys, quantity, token },
          );
          if (fee > 0n) {
            resolver.addReceiver({ type: "AnomaAddress", userPublicKeys: chain.feePublicKeys, quantity: fee, token });
          }
          return new PayloadBuilder(resolver.build(picked.map((n) => n.resource)))
            .withAuthorization(input.signingKey ?? keyring.authorityKeyPair.privateKey)
            .build();
        };

        let fee = 0n;
        let parameters = build(fee);
        for (let attempt = 0; attempt < 5; attempt++) {
          const needed = await input.estimate(parameters);
          if (fee * 100n >= needed * 95n) {
            return { total, fee, amount: total - fee, notes: picked.length, remaining: input.notes.length - picked.length, parameters };
          }
          fee = needed;
          if (fee * 2n > total) {
            throw new Error(`The fee (${formatUnits(fee, 18)} USDT) is more than half of ${formatUnits(total, 18)} USDT`);
          }
          parameters = build(fee);
        }
        throw new Error("The fee kept changing. Try again.");
      }

      export async function sendCashOut(
        plan: CashOutPlan,
        io = {
          submit: (p: Parameters) => submitTransaction(p),
          result: (id: string) => transactionResult(id),
          wait: () => new Promise<void>((resolve) => setTimeout(resolve, 5000)),
        },
      ): Promise<string> {
        const id = await io.submit(plan.parameters);
        for (let poll = 0; poll < 180; poll++) {
          const out = await io.result(id);
          const status = out.status.toLowerCase();
          if (status === "completed") return out.transactionHash ?? "";
          if (status === "failed" || status === "unprocessable") throw new Error(out.error ?? "AnomaPay refused it");
          await io.wait();
        }
        throw new Error(`Still not finished. Request ${id}. Check the balance before trying again.`);
      }
      ```
      `scripts/spike/cashout.ts`
      ```ts
      import "../nodeWasm";
      import { createInterface } from "node:readline/promises";
      import { initSdk } from "@anomaorg/anoma-app-sdk";
      import { formatUnits } from "viem";
      import { bscChainConfig, estimateFee } from "../../src/anomapay/backend";
      import { indexerRecords } from "../../src/anomapay/indexer";
      import { createChain } from "../../src/chain/rpc";
      import { stallKeyring } from "../../src/core/keys";
      import { parseDestination, planCashOut, sendCashOut } from "../../src/owner/cashout";
      import { spendableNotes } from "../../src/owner/notes";
      import { addEvidence, loadSeed } from "./files";

      await initSdk();
      const destination = parseDestination(process.argv[2] ?? "");
      const keyring = stallKeyring(loadSeed());
      const chain = createChain();
      const records = await indexerRecords(keyring.discoveryKeyPair);
      const notes = await spendableNotes(keyring, records, (n) => chain.isSpent(n));
      if (notes.length === 0) {
        console.log("No unspent notes yet. The indexer may still be catching up; try again in a minute.");
        process.exit(1);
      }
      const started = Date.now();
      const plan = await planCashOut({ keyring, notes, destination, chain: await bscChainConfig(), estimate: estimateFee });
      console.log(`Cash out ${formatUnits(plan.total, 18)} USDT from ${plan.notes} note(s)
      fee     ${formatUnits(plan.fee, 18)} USDT
      arrives ${formatUnits(plan.amount, 18)} USDT at ${process.argv[2]}`);
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      const answer = await rl.question("This moves real money. Type yes to send: ");
      rl.close();
      if (answer !== "yes") process.exit(1);
      const txHash = await sendCashOut(plan);
      console.log(`Done: ${txHash}`);
      addEvidence("cashout", { ok: true, txHash, total: plan.total, fee: plan.fee, seconds: Math.round((Date.now() - started) / 1000) });
      ```
      `scripts/spike/spendWithTillKeys.ts`
      ```ts
      // What a thief of the till could try. The request is sent with the stall itself as the destination,
      // so that even a wrong acceptance moves nothing away from the stall.
      import "../nodeWasm";
      import { NullifierKey, Resource, initSdk } from "@anomaorg/anoma-app-sdk";
      import { bscChainConfig, estimateFee } from "../../src/anomapay/backend";
      import { indexerRecords } from "../../src/anomapay/indexer";
      import { createChain } from "../../src/chain/rpc";
      import { payAddressOf, stallKeyring } from "../../src/core/keys";
      import { parseDestination, planCashOut, sendCashOut } from "../../src/owner/cashout";
      import { spendableNotes } from "../../src/owner/notes";
      import { addEvidence, loadSeed } from "./files";

      await initSdk();
      const keyring = stallKeyring(loadSeed());
      const chain = createChain();
      const notes = await spendableNotes(keyring, await indexerRecords(keyring.discoveryKeyPair), (n) => chain.isSpent(n));
      const note = notes[0];
      if (!note) throw new Error("No unspent note to try against");

      let withoutNullifierKey = "accepted";
      try {
        Resource.decode(note.resource).nullifier(new NullifierKey(crypto.getRandomValues(new Uint8Array(32))));
      } catch {
        withoutNullifierKey = "refused";
      }
      console.log(`Without the nullifier key: ${withoutNullifierKey}`);

      // A stronger thief than the till: give it the real nullifier key, but not the authority key.
      let wrongSignature = "accepted";
      let detail = "";
      try {
        const plan = await planCashOut({
          keyring,
          notes,
          destination: parseDestination(payAddressOf(keyring)),
          chain: await bscChainConfig(),
          estimate: estimateFee,
          signingKey: crypto.getRandomValues(new Uint8Array(32)),
        });
        await sendCashOut(plan);
      } catch (error) {
        wrongSignature = "refused";
        detail = error instanceof Error ? error.message : String(error);
      }
      console.log(`Without the authority key: ${wrongSignature} ${detail}`);
      addEvidence("wrongSignatureRefused", {
        ok: wrongSignature === "refused" && withoutNullifierKey === "refused",
        detail,
      });
      ```
- [ ] **Step 4: Run to confirm it passes**
      Run: `npx vitest run tests/cashout.test.ts && npm run typecheck`
      Expected: PASS
- [ ] **Step 5: Commit (kernel-performed — no agent runs this)**
      Message: `feat: plan and send a whole-note cash out`

---

### Task 1.10: HUMAN — refuse a thief, withdraw, look at BscScan

**Files:**
- Modify: `docs/evidence/payment-check.json`

**Depends on:** Task 1.8, Task 1.9
**Effort:** medium
**Model tier:** top
**Provides:** `the real payment check passed`
**Requires:** `docs/evidence/payment-check.json with received.ok`

This task uses the stall's keys and moves real money. **Only the builder runs it.** It registers the test stall's
discovery key with AnomaPay's indexer.

- [ ] **Step 1: Try to spend without the spending keys**
      Run: `npm run spike:spend-with-till-keys`
      Expected: "Without the nullifier key: refused" and "Without the authority key: refused". Read the reason: it must
      be about the signature or the proof. A network or fee error is not a refusal; rerun. If it is accepted, stop: spec §9.3 F5.
- [ ] **Step 2: Withdraw to your own wallet**
      Run: `npm run spike:cashout -- <your own wallet address>`
      Read the fee before typing `yes`. If it is above 0.5 USDT, answer anything else and send a second 1 USDT first.
      Expected: "Done: 0x…" and the amount minus fee in the wallet. If refused, spec §9.3 F4.
- [ ] **Step 3: Look at the payment on BscScan**
      Open `https://bscscan.com/tx/<received.txHash>`. Then add to `docs/evidence/payment-check.json`, in your words:
      ```json
      "explorer": {
        "ok": true,
        "amountVisible": false,
        "stallAddressVisible": false,
        "buyerAddressVisible": false,
        "appPrefilledTheSendLink": true,
        "secondsFromSendToPass": 75
      }
      ```
      Set each value to what you saw. `ok` is true only if no amount and no address of yours or the stall's appears.
- [ ] **Step 4: Confirm the evidence**
      Run: `node scripts/spike/checkEvidence.mjs done`
      Expected: PASS
- [ ] **Step 5: Commit (kernel-performed — no agent runs this)**
      Message: `docs: record the withdrawal and the refused spend`
