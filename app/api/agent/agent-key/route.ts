import { NextResponse } from "next/server";
import { deriveAgentPublicKey } from "@/lib/agent/keys";
import { isStellarContractAddress } from "@/lib/stellar/format";
import { STELLAR_CONFIG } from "@/lib/config";

export const runtime = "nodejs";

/**
 * Returns ONLY the public key (G...) for a wallet's server-derived agent signer
 * so the browser can attach it to the CallContract(USDC) rule with a passkey.
 * Never returns a secret key.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const walletAddress = searchParams.get("address")?.trim() ?? "";

  if (!isStellarContractAddress(walletAddress)) {
    return NextResponse.json(
      { error: "Provide a valid smart-account address (C...)." },
      { status: 400 },
    );
  }

  try {
    const publicKey = deriveAgentPublicKey(walletAddress);
    return NextResponse.json({
      walletAddress,
      agentPublicKey: publicKey,
      ed25519VerifierAddress: STELLAR_CONFIG.ed25519VerifierAddress,
      spendingLimitPolicyAddress: STELLAR_CONFIG.spendingLimitPolicyAddress,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not derive agent public key.",
      },
      { status: 500 },
    );
  }
}
