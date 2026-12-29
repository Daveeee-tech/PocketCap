import { NextResponse } from "next/server";
import type { PaymentPayload, PaymentRequirements } from "@x402/core/types";
import { getPocketCapFacilitator } from "@/lib/x402/facilitator";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`facilitator-settle:${ip}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        success: false,
        network: "stellar:testnet",
        transaction: "",
        errorReason: "rate_limited",
        errorMessage: `Too many settlement requests. Wait ${rl.retryAfterSeconds}s.`,
      },
      { status: 429 },
    );
  }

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
