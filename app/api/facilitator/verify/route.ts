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
          isValid: false,
          invalidReason: "invalid_request",
          invalidMessage: "Missing paymentPayload or paymentRequirements.",
        },
        { status: 400 },
      );
    }

    const facilitator = getPocketCapFacilitator();
    const result = await facilitator.verify(
      body.paymentPayload,
      body.paymentRequirements,
    );
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      {
        isValid: false,
        invalidReason: "unexpected_verify_error",
        invalidMessage:
          error instanceof Error ? error.message : "Verification error.",
      },
      { status: 500 },
    );
  }
}
