import { NextResponse } from "next/server";
import { isStellarAddress } from "@/lib/stellar/format";
import { checkUsdcRecipient } from "@/lib/stellar/trustline";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const address = searchParams.get("address")?.trim() ?? "";

  if (!isStellarAddress(address)) {
    return NextResponse.json(
      {
        valid: false,
        hasUsdcTrustline: false,
        reason: "Enter a valid Stellar address starting with G or C.",
      },
      { status: 400 },
    );
  }

  try {
    const check = await checkUsdcRecipient(address);
    return NextResponse.json({
      valid: true,
      ...check,
    });
  } catch (error) {
    return NextResponse.json(
      {
        valid: false,
        hasUsdcTrustline: false,
        reason:
          error instanceof Error
            ? error.message
            : "Could not verify recipient address.",
      },
      { status: 500 },
    );
  }
}
