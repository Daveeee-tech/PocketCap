import { NextResponse } from "next/server";
import { isStellarContractAddress } from "@/lib/stellar/format";
import { createChallengeToken } from "@/lib/wallet/session";
import { getDefaultRulePasskeySigners } from "@/lib/wallet/allowance";
import { createRpcServer } from "@/lib/stellar/rpc";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let body: { walletAddress?: string };
  try {
    body = (await request.json()) as { walletAddress?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const walletAddress = body.walletAddress?.trim() ?? "";
  if (!isStellarContractAddress(walletAddress)) {
    return NextResponse.json(
      { error: "Provide a valid smart-account address (C...)." },
      { status: 400 },
    );
  }

  const { nonce, challengeToken } = createChallengeToken(walletAddress);

  // Include on-chain Default-rule credential IDs so the browser selects the exact right passkey
  let allowCredentialIds: string[] = [];
  try {
    const signers = await getDefaultRulePasskeySigners(
      walletAddress,
      createRpcServer(),
    );
    allowCredentialIds = signers.map((s) => s.credentialIdBase64Url);
  } catch {
    allowCredentialIds = [];
  }

  return NextResponse.json({
    challenge: nonce,
    challengeToken,
    allowCredentialIds,
  });
}
