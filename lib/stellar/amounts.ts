import { APP_CONFIG } from "@/lib/config";

const DECIMALS = APP_CONFIG.usdcDecimals;
const SCALE = 10n ** BigInt(DECIMALS);

/**
 * Convert a human USDC string (e.g. "1", "0.25", "10.0000001") into exact
 * base units (bigint, 7 decimals: $10 = 100_000_000n).
 * Throws on invalid format, negative numbers, or > 7 decimal places.
 */
export function parseUsdcToBaseUnits(input: string): bigint {
  const trimmed = input.trim().replace(/^\$/, "").replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    throw new Error(`Invalid USDC amount: "${input}"`);
  }
  const [wholePart = "0", fracPart = ""] = trimmed.split(".");
  if (fracPart.length > DECIMALS) {
    throw new Error(
      `USDC supports at most ${DECIMALS} decimal places (got "${input}")`,
    );
  }
  const paddedFrac = fracPart.padEnd(DECIMALS, "0");
  return BigInt(wholePart) * SCALE + BigInt(paddedFrac);
}

/**
 * Format exact USDC base units (bigint) as a fixed decimal string (e.g. "1.00").
 * Always keeps at least 2 decimal places for display, trimming trailing zeros
 * beyond 2 decimals.
 */
export function formatBaseUnitsToUsdc(
  baseUnits: bigint,
  options?: { minDecimals?: number; maxDecimals?: number },
): string {
  const minDecimals = options?.minDecimals ?? 2;
  const maxDecimals = options?.maxDecimals ?? DECIMALS;
  const negative = baseUnits < 0n;
  const abs = negative ? -baseUnits : baseUnits;
  const whole = abs / SCALE;
  const fracRaw = (abs % SCALE).toString().padStart(DECIMALS, "0");
  let frac = fracRaw.slice(0, maxDecimals).replace(/0+$/, "");
  if (frac.length < minDecimals) {
    frac = frac.padEnd(minDecimals, "0");
  }
  const prefix = negative ? "-" : "";
  return frac.length > 0 ? `${prefix}${whole.toString()}.${frac}` : `${prefix}${whole.toString()}`;
}

/** Format base units as USD-style display string, e.g. "$1.00" or "-$0.25". */
export function formatUsdDisplay(baseUnits: bigint): string {
  if (baseUnits < 0n) {
    return `-$${formatBaseUnitsToUsdc(-baseUnits)}`;
  }
  return `$${formatBaseUnitsToUsdc(baseUnits)}`;
}

/** Format a whole/decimal USDC string cleanly as "$0.25". */
export function formatUsdcStringDisplay(input: string): string {
  return formatUsdDisplay(parseUsdcToBaseUnits(input));
}
