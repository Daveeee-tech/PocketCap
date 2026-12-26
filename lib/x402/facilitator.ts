import { x402Facilitator } from "@x402/core/facilitator";
import { createEd25519Signer } from "@x402/stellar";
import { STELLAR_CONFIG } from "@/lib/config";
import {
  getFacilitatorSecretKey,
  getX402ColdFeeCapStroops,
  getX402MaxFeeStroops,
} from "@/lib/stellar/env";
import { PolicyAwareExactStellarScheme } from "@/lib/x402/vendor/stellar-x402-policies/scheme";

let cachedFacilitator: x402Facilitator | null = null;

/**
 * Returns our server-side policy-aware x402 facilitator.
 *
 * Uses `PolicyAwareExactStellarScheme` (vendored Apache-2.0 from
 * JoseCToscano/stellar-x402-policies, adapted for @x402/stellar 2.35.x and
 * @stellar/stellar-sdk 17.x):
 * - Allows non-balance-moving events from our v0.8.0 spending-limit policy contract.
 * - Requires EXACTLY ONE USDC transfer matching from, to, and amount.
 * - Rejects mint, burn, clawback, approve, set_authorized, and unknown emitters.
 * - Raises maxTransactionFeeStroops above @x402/stellar's 50,000-stroop default
 *   (configurable via X402_MAX_FEE_STROOPS, default 1,000,000).
 */
export function getPocketCapFacilitator(options?: {
  facilitatorSecretKey?: string;
  maxTransactionFeeStroops?: number;
  policyContracts?: string[];
}): x402Facilitator {
  const isDefault =
    !options?.facilitatorSecretKey &&
    !options?.maxTransactionFeeStroops &&
    !options?.policyContracts;

  if (isDefault && cachedFacilitator) {
    return cachedFacilitator;
  }

  const secretKey = options?.facilitatorSecretKey ?? getFacilitatorSecretKey();
  const signer = createEd25519Signer(secretKey, STELLAR_CONFIG.x402Network);
  const maxFee = options?.maxTransactionFeeStroops ?? getX402MaxFeeStroops();
  const coldFee = getX402ColdFeeCapStroops();
  const policyContracts = options?.policyContracts ?? [
    STELLAR_CONFIG.spendingLimitPolicyAddress,
  ];

  const scheme = new PolicyAwareExactStellarScheme([signer], {
    rpcConfig: {
      url: STELLAR_CONFIG.rpcUrl,
      horizonUrl: STELLAR_CONFIG.horizonUrl,
    },
    areFeesSponsored: true,
    feeProfile: "warm",
    warmCapStroops: maxFee,
    coldCapStroops: coldFee,
    maxTransactionFeeStroops: maxFee,
    policyContracts,
  });

  const facilitator = new x402Facilitator().register(
    STELLAR_CONFIG.x402Network,
    scheme,
  );

  if (isDefault) {
    cachedFacilitator = facilitator;
  }

  return facilitator;
}

export function resetFacilitatorCache(): void {
  cachedFacilitator = null;
}
