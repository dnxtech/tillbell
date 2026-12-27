import "../nodeWasm";
import { writeFileSync } from "node:fs";
import { initSdk } from "@anomaorg/anoma-app-sdk";
import { toHex } from "viem";
import { createChain, simRpcs, type Receipt } from "../../src/chain/rpc";
import { payAddressOf, stallKeyring } from "../../src/core/keys";
import { simulatePayment } from "../../src/sim/pay";
import { startFork } from "./fork";

await initSdk();
// A throwaway stall. Only its read key is written, which the recording needs; nothing real can be sent to it.
const keyring = stallKeyring(crypto.getRandomValues(new Uint8Array(32)));
const payAddress = payAddressOf(keyring);
const node = await startFork({ port: 8599, lan: false });
try {
  const chain = createChain(fetch, simRpcs(node.url));
  const receipts: Receipt[] = [];
  for (const amount of [10n ** 18n, 5n * 10n ** 17n]) {
    const { txHash } = await simulatePayment({ url: node.url, payAddress, amount });
    receipts.push((await chain.receipt(txHash))!);
  }
  const recording = { name: "Demo stall", payAddress, encryptionKey: toHex(keyring.encryptionKeyPair.privateKey), receipts };
  writeFileSync("src/demo/recorded.json", `${JSON.stringify(recording, null, 2)}\n`);
  console.log("Recorded two simulated payments");
} finally {
  node.stop();
}
