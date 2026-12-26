import {
  DEMO_SERVICES,
  STELLAR_CONFIG,
  getServiceById,
  getServicePriceUsdc,
  type DemoServiceDefinition,
} from "@/lib/config";
import { parseUsdcToBaseUnits } from "@/lib/stellar/amounts";

export interface PaymentRequirementCheckInput {
  serviceId: string;
  network: string;
  asset: string;
  payTo: string;
  amountBaseUnits: string;
}

export interface AllowlistValidationResult {
  ok: boolean;
  reason?: string;
  service?: DemoServiceDefinition;
  expectedAmountBaseUnits?: bigint;
}

/**
 * Validates an HTTP 402 payment requirement against the server's strict
 * service allowlist, USDC contract, Stellar Testnet network, expected
 * merchant address, and configured price.
 */
export function validatePaymentRequirementAgainstAllowlist(
  input: PaymentRequirementCheckInput,
  expectedMerchantAddress: string,
): AllowlistValidationResult {
  const service = getServiceById(input.serviceId);
  if (!service) {
    return {
      ok: false,
      reason: `Service "${input.serviceId}" is not in the allowlist.`,
    };
  }

  if (input.network !== STELLAR_CONFIG.x402Network) {
    return {
      ok: false,
      reason: `Unexpected network "${input.network}" (expected "${STELLAR_CONFIG.x402Network}").`,
    };
  }

  if (input.asset !== STELLAR_CONFIG.usdcContractId) {
    return {
      ok: false,
      reason: `Unexpected asset "${input.asset}" (expected Testnet USDC contract).`,
    };
  }

  if (!expectedMerchantAddress || input.payTo !== expectedMerchantAddress) {
    return {
      ok: false,
      reason: `Recipient "${input.payTo}" does not match the allowlisted merchant address.`,
    };
  }

  const expectedAmountBaseUnits = parseUsdcToBaseUnits(
    getServicePriceUsdc(service),
  );
  let actualAmount: bigint;
  try {
    if (!/^\d+$/.test(input.amountBaseUnits.trim())) {
      throw new Error("Non-integer amount");
    }
    actualAmount = BigInt(input.amountBaseUnits.trim());
  } catch {
    return {
      ok: false,
      reason: `Invalid payment amount "${input.amountBaseUnits}".`,
    };
  }

  if (actualAmount !== expectedAmountBaseUnits) {
    return {
      ok: false,
      reason: `Price mismatch for "${service.name}": server asked for ${actualAmount.toString()} base units, expected ${expectedAmountBaseUnits.toString()}.`,
    };
  }

  return {
    ok: true,
    service,
    expectedAmountBaseUnits,
  };
}

export function listAllowlistedServiceIds(): string[] {
  return DEMO_SERVICES.map((s) => s.id);
}
