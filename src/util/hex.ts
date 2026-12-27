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
