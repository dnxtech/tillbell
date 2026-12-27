import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { rpc, switchOffProofs } from "../../src/sim/node";

const SOURCE = "https://bsc-rpc.publicnode.com"; // public state is read from here; nothing is sent

export const anvilArgs = ({ port, lan }: { port: number; lan: boolean }): string[] => [
  "--fork-url", SOURCE,
  "--port", String(port),
  "--host", lan ? "0.0.0.0" : "127.0.0.1",
  "--block-time", "1",
  "--silent",
];

export async function startFork(options: { port: number; lan: boolean }): Promise<{ url: string; stop(): void }> {
  const local = join(homedir(), ".foundry", "bin", "anvil");
  const child = spawn(existsSync(local) ? local : "anvil", anvilArgs(options), { stdio: "inherit" });
  const url = `http://127.0.0.1:${options.port}`;
  const stop = () => void child.kill();
  let failed: Error | undefined;
  child.on("error", () => (failed = new Error("anvil not found: install Foundry")));
  child.on("exit", (code) => (failed ??= new Error(`anvil stopped with code ${code}`)));
  for (let attempt = 0; attempt < 60; attempt++) {
    if (failed) throw failed;
    try {
      await rpc(fetch, url, "eth_blockNumber", []);
      await switchOffProofs(url);
      return { url, stop };
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  stop();
  throw new Error("The fork did not start");
}
