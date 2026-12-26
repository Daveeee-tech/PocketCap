import { describe, expect, it } from "vitest";
import {
  formatBaseUnitsToUsdc,
  formatUsdDisplay,
  parseUsdcToBaseUnits,
} from "@/lib/stellar/amounts";

describe("USDC 7-decimal base unit conversion", () => {
  it("converts whole dollars to 7-decimal base units", () => {
    expect(parseUsdcToBaseUnits("10")).toBe(100_000_000n);
    expect(parseUsdcToBaseUnits("$1")).toBe(10_000_000n);
    expect(parseUsdcToBaseUnits("0")).toBe(0n);
  });

  it("converts fractional amounts accurately", () => {
    expect(parseUsdcToBaseUnits("0.05")).toBe(500_000n);
    expect(parseUsdcToBaseUnits("0.25")).toBe(2_500_000n);
    expect(parseUsdcToBaseUnits("2.00")).toBe(20_000_000n);
    expect(parseUsdcToBaseUnits("0.0000001")).toBe(1n);
    expect(parseUsdcToBaseUnits("1,250.50")).toBe(12_505_000_000n);
  });

  it("rejects invalid inputs and too many decimals", () => {
    expect(() => parseUsdcToBaseUnits("-1")).toThrow();
    expect(() => parseUsdcToBaseUnits("abc")).toThrow();
    expect(() => parseUsdcToBaseUnits("")).toThrow();
    expect(() => parseUsdcToBaseUnits("1.12345678")).toThrow();
  });

  it("formats base units back to display strings", () => {
    expect(formatBaseUnitsToUsdc(100_000_000n)).toBe("10.00");
    expect(formatBaseUnitsToUsdc(500_000n)).toBe("0.05");
    expect(formatBaseUnitsToUsdc(1n)).toBe("0.0000001");
    expect(formatUsdDisplay(2_500_000n)).toBe("$0.25");
    expect(formatUsdDisplay(-2_500_000n)).toBe("-$0.25");
  });
});
