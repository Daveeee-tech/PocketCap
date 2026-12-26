import { describe, expect, it } from "vitest";
import { validatePaymentRequirementAgainstAllowlist } from "@/lib/agent/allowlist";
import { STELLAR_CONFIG } from "@/lib/config";

const MERCHANT = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

describe("x402 service allowlist validation", () => {
  it("accepts exact match for weather service", () => {
    const result = validatePaymentRequirementAgainstAllowlist(
      {
        serviceId: "weather",
        network: STELLAR_CONFIG.x402Network,
        asset: STELLAR_CONFIG.usdcContractId,
        payTo: MERCHANT,
        amountBaseUnits: "500000", // $0.05
      },
      MERCHANT,
    );
    expect(result.ok).toBe(true);
    expect(result.expectedAmountBaseUnits).toBe(500_000n);
  });

  it("rejects unknown service IDs", () => {
    const result = validatePaymentRequirementAgainstAllowlist(
      {
        serviceId: "evil-service",
        network: STELLAR_CONFIG.x402Network,
        asset: STELLAR_CONFIG.usdcContractId,
        payTo: MERCHANT,
        amountBaseUnits: "500000",
      },
      MERCHANT,
    );
    expect(result.ok).toBe(false);
  });

  it("rejects wrong network, asset, recipient, or price", () => {
    expect(
      validatePaymentRequirementAgainstAllowlist(
        {
          serviceId: "weather",
          network: "stellar:pubnet",
          asset: STELLAR_CONFIG.usdcContractId,
          payTo: MERCHANT,
          amountBaseUnits: "500000",
        },
        MERCHANT,
      ).ok,
    ).toBe(false);

    expect(
      validatePaymentRequirementAgainstAllowlist(
        {
          serviceId: "weather",
          network: STELLAR_CONFIG.x402Network,
          asset: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
          payTo: MERCHANT,
          amountBaseUnits: "500000",
        },
        MERCHANT,
      ).ok,
    ).toBe(false);

    expect(
      validatePaymentRequirementAgainstAllowlist(
        {
          serviceId: "weather",
          network: STELLAR_CONFIG.x402Network,
          asset: STELLAR_CONFIG.usdcContractId,
          payTo: "GBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBQ7S",
          amountBaseUnits: "500000",
        },
        MERCHANT,
      ).ok,
    ).toBe(false);

    expect(
      validatePaymentRequirementAgainstAllowlist(
        {
          serviceId: "weather",
          network: STELLAR_CONFIG.x402Network,
          asset: STELLAR_CONFIG.usdcContractId,
          payTo: MERCHANT,
          amountBaseUnits: "9999999",
        },
        MERCHANT,
      ).ok,
    ).toBe(false);
  });
});
