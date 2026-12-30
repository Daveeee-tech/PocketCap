import { NextResponse } from "next/server";
import type { PaymentPayload } from "@x402/core/types";
import { getServiceById, type ServiceId } from "@/lib/config";
import { getPocketCapFacilitator } from "@/lib/x402/facilitator";
import {
  buildPaymentRequirementsForService,
  getLiveStellarServicePayload,
} from "@/lib/x402/services";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Paid demo API route implementing HTTP 402 Payment Required with x402 v2.
 * - Without a valid `X-PAYMENT` header: responds 402 with exact USDC requirements.
 * - With a valid `X-PAYMENT` header (base64 JSON PaymentPayload): verifies and settles
 *   on Stellar Testnet via our policy-aware facilitator, then returns sample data + real hash.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const service = getServiceById(id);
  if (!service) {
    return NextResponse.json({ error: "Service not found." }, { status: 404 });
  }

  let requirements;
  try {
    requirements = buildPaymentRequirementsForService(service.id as ServiceId);
  } catch (error) {
    console.error("[api/agent/services] Service config error:", error);
    return NextResponse.json(
      { error: "This paid demo service isn't available right now. Please try again later." },
      { status: 503 },
    );
  }

  const paymentHeader =
    request.headers.get("PAYMENT-SIGNATURE") ??
    request.headers.get("X-PAYMENT");

  if (!paymentHeader) {
    const paymentRequiredBody = {
      x402Version: 2,
      error: "Payment required to access this data service.",
      resource: {
        url: service.path,
        description: service.description,
        mimeType: "application/json",
      },
      accepts: [requirements],
    };
    const encoded = Buffer.from(JSON.stringify(paymentRequiredBody), "utf8").toString("base64");
    return NextResponse.json(paymentRequiredBody, {
      status: 402,
      headers: {
        "PAYMENT-REQUIRED": encoded,
      },
    });
  }

  let paymentPayload: PaymentPayload;
  try {
    const decoded = Buffer.from(paymentHeader, "base64").toString("utf8");
    paymentPayload = JSON.parse(decoded) as PaymentPayload;
  } catch {
    return NextResponse.json(
      { error: "Invalid payment header encoding." },
      { status: 400 },
    );
  }

  const facilitator = getPocketCapFacilitator();
  const verifyRes = await facilitator.verify(paymentPayload, requirements);
  if (!verifyRes.isValid) {
    return NextResponse.json(
      {
        error: "Payment rejected by facilitator verification.",
        reason: verifyRes.invalidReason,
        detail: verifyRes.invalidMessage,
      },
      { status: 402 },
    );
  }

  const settleRes = await facilitator.settle(paymentPayload, requirements);
  if (!settleRes.success || !settleRes.transaction) {
    return NextResponse.json(
      {
        error: "Payment settlement failed on Stellar Testnet.",
        reason: settleRes.errorReason,
        detail: settleRes.errorMessage,
      },
      { status: 402 },
    );
  }

  const data = await getLiveStellarServicePayload(
    service.id as ServiceId,
    settleRes.payer,
  );
  return NextResponse.json({
    serviceId: service.id,
    serviceName: service.name,
    sampleDataLabel: service.sampleDataLabel,
    data,
    payment: {
      settled: true,
      transactionHash: settleRes.transaction,
      network: settleRes.network,
      payer: settleRes.payer,
      amountBaseUnits: requirements.amount,
      payTo: requirements.payTo,
    },
  });
}
