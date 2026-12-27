import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  plugins: [react()],
  optimizeDeps: { exclude: ["@anomaorg/arm-bindings"] },
  build: { target: "es2023" },
});
