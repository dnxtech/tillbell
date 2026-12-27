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
