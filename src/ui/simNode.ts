/** The local fork runs beside the app: same host, port 8545. */
export const simUrl = (): string => `http://${location.hostname}:8545`;
