import "../scripts/nodeWasm";

// UI tests run in jsdom and never touch the crypto bindings.
if (typeof window === "undefined") {
  const { initSdk } = await import("@anomaorg/anoma-app-sdk");
  await initSdk();
}
