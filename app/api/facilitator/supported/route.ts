import { NextResponse } from "next/server";
import { getPocketCapFacilitator } from "@/lib/x402/facilitator";

export const runtime = "nodejs";

export async function GET() {
  try {
    const facilitator = getPocketCapFacilitator();
    return NextResponse.json(facilitator.getSupported());
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Facilitator not configured.",
      },
      { status: 500 },
    );
  }
}
