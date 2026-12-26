import { STELLAR_CONFIG } from "@/lib/config";
import { isStellarContractAddress } from "@/lib/stellar/format";

export interface TrustlineCheckResult {
  exists: boolean;
  isContract: boolean;
  hasUsdcTrustline: boolean;
  reason?: string;
}

/**
 * Checks whether a Stellar address can receive Testnet USDC.
 * - `C...` smart contract accounts hold SAC tokens directly (no classic trustline needed).
 * - `G...` classic accounts MUST exist and have a USDC trustline to `STELLAR_CONFIG.usdcIssuer`.
 */
export async function checkUsdcRecipient(
  address: string,
): Promise<TrustlineCheckResult> {
  const trimmed = address.trim();
  if (isStellarContractAddress(trimmed)) {
    return {
      exists: true,
      isContract: true,
      hasUsdcTrustline: true,
    };
  }

  const url = `${STELLAR_CONFIG.horizonUrl.replace(/\/$/, "")}/accounts/${encodeURIComponent(trimmed)}`;
  const res = await fetch(url, { cache: "no-store" });
  if (res.status === 404) {
    return {
      exists: false,
      isContract: false,
      hasUsdcTrustline: false,
      reason:
        "This classic Stellar address is not funded yet on Testnet, so it has no USDC trustline.",
    };
  }
  if (!res.ok) {
    throw new Error(`Horizon lookup failed (${res.status}).`);
  }

  const data = (await res.json()) as {
    balances?: Array<{
      asset_type: string;
      asset_code?: string;
      asset_issuer?: string;
    }>;
  };
  const hasUsdc = (data.balances ?? []).some(
    (b) =>
      b.asset_code === "USDC" && b.asset_issuer === STELLAR_CONFIG.usdcIssuer,
  );

  if (!hasUsdc) {
    return {
      exists: true,
      isContract: false,
      hasUsdcTrustline: false,
      reason:
        "This account does not have a Testnet USDC trustline yet. Add a USDC trustline before sending.",
    };
  }

  return {
    exists: true,
    isContract: false,
    hasUsdcTrustline: true,
  };
}
