import type { PaymentRequirements } from "@x402/core/types";
import {
  STELLAR_CONFIG,
  getServiceById,
  getServicePriceUsdc,
  type ServiceId,
} from "@/lib/config";
import { parseUsdcToBaseUnits } from "@/lib/stellar/amounts";
import { getMerchantPublicKey } from "@/lib/stellar/env";

export function buildPaymentRequirementsForService(
  serviceId: ServiceId,
): PaymentRequirements {
  const service = getServiceById(serviceId);
  if (!service) {
    throw new Error(`Unknown service: ${serviceId}`);
  }
  const priceUsdc = getServicePriceUsdc(service);
  const amount = parseUsdcToBaseUnits(priceUsdc).toString();
  return {
    scheme: "exact",
    network: STELLAR_CONFIG.x402Network,
    amount,
    asset: STELLAR_CONFIG.usdcContractId,
    payTo: getMerchantPublicKey(),
    maxTimeoutSeconds: 60,
    extra: {
      areFeesSponsored: true,
      serviceId: service.id,
      serviceName: service.name,
    },
  };
}

export function getSampleServicePayload(serviceId: ServiceId) {
  const generatedAt = new Date().toISOString();
  switch (serviceId) {
    case "weather":
      return {
        label: "Sample data",
        generatedAt,
        location: "Lagos, Nigeria",
        condition: "Warm and breezy, partly cloudy",
        temperatureC: 30,
        humidityPct: 74,
        rainChancePct: 20,
        windKph: 16,
      };
    case "market-brief":
      return {
        label: "Sample data",
        generatedAt,
        headline: "Stablecoin rails hold tight spreads on West Africa corridors",
        points: [
          "USDC settlement times averaged 5 seconds on Stellar Testnet samples.",
          "Mid-market FX liquidity narrowed slightly after London open.",
          "Short-duration treasury yields remain steady across benchmark desks.",
        ],
      };
    case "premium-report":
      return {
        label: "Sample data",
        generatedAt,
        title: "Regional Agentic Payments & Liquidity Research Brief",
        summary:
          "Sample institutional report demonstrating high-value x402 data unlocked only after the wallet owner raised the 24-hour spending cap via passkey.",
        sections: [
          {
            heading: "Corridor velocity",
            detail:
              "Automated API purchases cluster under $0.50 per call, while research briefs typically exceed $1.00.",
          },
          {
            heading: "Controls & guardrails",
            detail:
              "Rolling 24-hour on-chain caps combined with explicit human approval prevent runaway agent spend without slowing down routine calls.",
          },
          {
            heading: "Settlement efficiency",
            detail:
              "Single-operation Soroban token transfers with sponsored fees keep micro-purchases predictable for automated buyers.",
          },
        ],
      };
  }
}
