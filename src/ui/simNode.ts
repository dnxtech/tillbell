/** The local fork runs beside the app: same host, port 8545. */
export const simUrl = (): string => `http://${location.hostname}:8545`;

/** A phone cannot open "localhost": a QR code made on this computer needs its network address. */
export function phoneSite(site: string, lanIp: string): string {
  const url = new URL(site);
  if (!lanIp || (url.hostname !== "localhost" && url.hostname !== "127.0.0.1")) return site;
  url.hostname = lanIp;
  return url.href;
}
