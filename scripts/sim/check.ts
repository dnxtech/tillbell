import "../nodeWasm";
import { initSdk } from "@anomaorg/anoma-app-sdk";
import { toHex } from "viem";
import { createChain, simRpcs } from "../../src/chain/rpc";
import { payAddressOf, stallKeyring, tillKeys } from "../../src/core/keys";
import { scanRange } from "../../src/core/scan";
import { simulatePayment } from "../../src/sim/pay";
import { startFork } from "./fork";

await initSdk();
const stall = (fill: number) => {
  const keyring = stallKeyring(new Uint8Array(32).fill(fill));
  return tillKeys("check", payAddressOf(keyring), toHex(keyring.encryptionKeyPair.privateKey));
};
const node = await startFork({ port: 8599, lan: false });
let ok = false;
try {
  const chain = createChain(fetch, simRpcs(node.url));
  const before = await chain.blockNumber();
  const mine = stall(1);
  await simulatePayment({ url: node.url, payAddress: mine.payAddress, amount: 10n ** 18n });
  const head = await chain.blockNumber();
  const got = (await scanRange(chain, mine, before + 1, head, new Set())).payments;
  const other = (await scanRange(chain, stall(2), before + 1, head, new Set())).payments;
  ok = got.length === 1 && got[0]!.amount === 10n ** 18n && other.length === 0;
} finally {
  node.stop();
}
console.log(ok ? "PASS: the stall's till hears the simulated payment and another stall's does not" : "FAIL");
process.exit(ok ? 0 : 1);
