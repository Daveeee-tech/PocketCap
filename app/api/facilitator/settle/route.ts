import { NextResponse } from "next/server";
import type { PaymentPayload, PaymentRequirements } from "@x402/core/types";
import { getPocketCapFacilitator } from "@/lib/x402/facilitator";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      paymentPayload?: PaymentPayload;
      paymentRequirements?: PaymentRequirements;
    };
    if (!body.paymentPayload || !body.paymentRequirements) {
      return NextResponse.json(
        {
          success: false,
          network: "stellar:testnet",
          transaction: "",
          errorReason: "invalid_request",
          errorMessage: "Missing paymentPayload or paymentRequirements.",
        },
        { status: 400 },
      );
    }

    const facilitator = getPocketCapFacilitator();
    const result = await facilitator.settle(
      body.paymentPayload,
      body.paymentRequirements,
    );
    return NextResponse.json(result, { status: result.success ? 200 : 400 });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        network: "stellar:testnet",
        transaction: "",
        errorReason: "unexpected_settle_error",
        errorMessage:
          error instanceof Error ? error.message : "Settlement error.",
      },
      { status: 500 },
    );
  }
}
