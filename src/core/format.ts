import { formatUnits } from "viem";

export function formatUsdt(amount: bigint): string {
  if (amount > 0n && amount < 10n ** 14n) return "less than 0.0001";
  const [whole = "0", fraction = ""] = formatUnits(amount, 18).split(".");
  const kept = fraction.slice(0, 4).replace(/0+$/, "");
  return kept ? `${whole}.${kept.padEnd(2, "0")}` : whole;
}

export const speechFor = (amount: bigint): string => `${formatUsdt(amount)} U S D T received`;
