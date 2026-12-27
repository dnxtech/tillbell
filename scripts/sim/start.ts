import { startFork } from "./fork";

const lan = process.argv.includes("--lan");
const node = await startFork({ port: 8545, lan });
console.log(`Simulated chain at ${node.url}${lan ? " (also on your local network)" : ""}. Proofs are switched off.
No real money. Ctrl+C to stop.`);
process.on("SIGINT", () => {
  node.stop();
  process.exit(0);
});
