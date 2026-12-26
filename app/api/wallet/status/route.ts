import { NextResponse } from "next/server";
import { STELLAR_CONFIG } from "@/lib/config";
import { createRpcServer, getUsdcBalanceBaseUnits } from "@/lib/stellar/rpc";
import { formatUsdDisplay } from "@/lib/stellar/amounts";
import { isStellarContractAddress } from "@/lib/stellar/format";
import { readAgentAllowanceOnChain } from "@/lib/wallet/allowance";
import { deriveAgentPublicKey } from "@/lib/agent/keys";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const address = searchParams.get("address")?.trim() ?? "";

  if (!isStellarContractAddress(address)) {
    return NextResponse.json(
      { error: "Provide a valid smart-account contract address (C...)." },
      { status: 400 },
    );
  }

  try {
    const server = createRpcServer();
    const [balanceBaseUnits, allowance] = await Promise.all([
      getUsdcBalanceBaseUnits(address, server),
      readAgentAllowanceOnChain(address, server),
    ]);

    let derivedAgentPublicKey: string | null = null;
    try {
      derivedAgentPublicKey = deriveAgentPublicKey(address);
    } catch {
      derivedAgentPublicKey = null;
    }

    return NextResponse.json({
      address,
      network: STELLAR_CONFIG.x402Network,
      balanceBaseUnits: balanceBaseUnits.toString(),
      balanceDisplay: formatUsdDisplay(balanceBaseUnits),
      derivedAgentPublicKey,
      allowance,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not load wallet status from Stellar Testnet.",
      },
      { status: 500 },
    );
  }
}
