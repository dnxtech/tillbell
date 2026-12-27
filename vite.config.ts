import { networkInterfaces } from "node:os";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const lanIp = () =>
  Object.values(networkInterfaces())
    .flat()
    .find((n) => n?.family === "IPv4" && !n.internal)?.address ?? "";

export default defineConfig(({ command }) => ({
  base: "./",
  plugins: [react()],
  optimizeDeps: { exclude: ["@anomaorg/arm-bindings"] },
  build: { target: "es2023" },
  // Only the dev server started with --host learns this machine's address; a published build never does.
  define: {
    "import.meta.env.VITE_LAN_IP": JSON.stringify(command === "serve" && process.argv.includes("--host") ? lanIp() : ""),
  },
}));
