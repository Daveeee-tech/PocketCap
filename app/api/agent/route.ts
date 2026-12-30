import dns from "node:dns";
import { NextResponse } from "next/server";

dns.setDefaultResultOrder("ipv4first");
import { streamText, tool, stepCountIs, convertToModelMessages, type UIMessage } from "ai";
import { google } from "@ai-sdk/google";
import { anthropic } from "@ai-sdk/anthropic";
import { z } from "zod";
import {
  APP_CONFIG,
  DEMO_SERVICES,
  getServiceById,
  getServicePriceUsdc,
} from "@/lib/config";
import { AGENT_SYSTEM_PROMPT } from "@/lib/agent/prompt";
import { deriveAgentKeypair } from "@/lib/agent/keys";
import { validatePaymentRequirementAgainstAllowlist } from "@/lib/agent/allowlist";
import { getMerchantPublicKey } from "@/lib/stellar/env";
import {
  formatUsdDisplay,
  parseUsdcToBaseUnits,
} from "@/lib/stellar/amounts";
import { createRpcServer, getUsdcBalanceBaseUnits } from "@/lib/stellar/rpc";
import { readAgentAllowanceOnChain } from "@/lib/wallet/allowance";
import { readSessionFromRequest } from "@/lib/wallet/session";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { buildAndSignSmartAccountX402Payment } from "@/lib/x402/client-signer";
import { buildPaymentRequirementsForService } from "@/lib/x402/services";
import { saveTransactionRecord } from "@/lib/db/transactions";
import type { ServiceId } from "@/lib/config";

export const runtime = "nodejs";
export const maxDuration = 60;

function selectModel() {
  const customModel = process.env.AI_MODEL?.trim();
  const hasGoogle = Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim());
  const hasAnthropic = Boolean(process.env.ANTHROPIC_API_KEY?.trim());

  if (hasGoogle) {
    return google(customModel || "gemini-3.5-flash-lite");
  }
  if (hasAnthropic) {
    return anthropic(customModel || "claude-sonnet-4-5");
  }
  throw new Error(
    "No AI API key configured. Add GOOGLE_GENERATIVE_AI_API_KEY (or ANTHROPIC_API_KEY) to .env.local.",
  );
}

/**
 * Streaming AI agent chat route.
 * Strictly exposes ONLY the 4 allowed tools:
 * - get_wallet_status
 * - list_services
 * - buy_service(service_id)
 * - request_limit_increase(new_limit, reason)
 */
export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`agent:${ip}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many chat requests. Wait ${rl.retryAfterSeconds}s.` },
      { status: 429 },
    );
  }

  const session = readSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { error: "Sign in with your passkey to use the PocketCap agent." },
      { status: 401 },
    );
  }

  let body: { messages?: UIMessage[]; appOrigin?: string };
  try {
    body = (await request.json()) as { messages?: UIMessage[]; appOrigin?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const walletAddress = session.walletAddress;
  const configuredOrigin = process.env.NEXT_PUBLIC_APP_URL?.trim()
    .replace(/^['"]|['"]$/g, "")
    .trim();
  const origin = configuredOrigin || new URL(request.url).origin;

  let model;
  try {
    model = selectModel();
  } catch (err) {
    console.error("[api/agent] AI model configuration error:", err);
    return NextResponse.json(
      {
        error:
          "The PocketCap AI agent isn't available on this server right now. Please try again shortly.",
      },
      { status: 503 },
    );
  }

  const rpcServer = createRpcServer();

  const result = streamText({
    model,
    maxRetries: 3,
    system: AGENT_SYSTEM_PROMPT,
    messages: await convertToModelMessages(body.messages ?? []),
    stopWhen: stepCountIs(APP_CONFIG.maxAgentSteps),
    tools: {
      get_wallet_status: tool({
        description:
          "Read the wallet's real USDC balance, agent key status, daily limit (24-hour rolling window), amount spent, and amount remaining.",
        inputSchema: z.object({}),
        execute: async () => {
          const [balanceBaseUnits, allowance] = await Promise.all([
            getUsdcBalanceBaseUnits(walletAddress, rpcServer),
            readAgentAllowanceOnChain(walletAddress, rpcServer),
          ]);
          return {
            walletAddress,
            balanceBaseUnits: balanceBaseUnits.toString(),
            balanceDisplay: formatUsdDisplay(balanceBaseUnits),
            agentEnabled: allowance.enabled,
            agentExpired: allowance.expired,
            ruleId: allowance.ruleId,
            dailyLimitBaseUnits: allowance.limitBaseUnits,
            dailyLimitDisplay: formatUsdDisplay(BigInt(allowance.limitBaseUnits)),
            spentLast24hBaseUnits: allowance.spentInWindowBaseUnits,
            spentLast24hDisplay: formatUsdDisplay(
              BigInt(allowance.spentInWindowBaseUnits),
            ),
            remainingBaseUnits: allowance.remainingBaseUnits,
            remainingDisplay: formatUsdDisplay(
              BigInt(allowance.remainingBaseUnits),
            ),
            windowLedgers: allowance.windowLedgers,
          };
        },
      }),

      list_services: tool({
        description:
          "List the allowlisted paid data services the agent can buy via x402.",
        inputSchema: z.object({}),
        execute: async () => {
          return {
            services: DEMO_SERVICES.map((s) => {
              const price = getServicePriceUsdc(s);
              return {
                id: s.id,
                name: s.name,
                description: s.description,
                priceUsdc: price,
                priceDisplay: formatUsdDisplay(parseUsdcToBaseUnits(price)),
                sampleDataLabel: s.sampleDataLabel,
              };
            }),
          };
        },
      }),

      buy_service: tool({
        description:
          "Attempt to buy an allowlisted paid data service using the smart account's agent key via x402. NEVER pre-refuse if it looks over the limit; let the smart account enforce the rule on-chain.",
        inputSchema: z.object({
          service_id: z.enum(["weather", "market-brief", "premium-report"]),
        }),
        execute: async ({ service_id }) => {
          const service = getServiceById(service_id);
          if (!service) {
            return {
              status: "rejected" as const,
              reason: "Service is not in the allowlist.",
            };
          }

          // 1. Call service -> receive real HTTP 402 payment requirements
          const serviceUrl = `${origin.replace(/\/$/, "")}${service.path}`;
          const defaultPriceUnits = parseUsdcToBaseUnits(
            getServicePriceUsdc(service),
          ).toString();
          const defaultPriceDisplay = formatUsdDisplay(BigInt(defaultPriceUnits));
          let initialRes: Response;
          try {
            initialRes = await fetch(serviceUrl, { cache: "no-store" });
          } catch (fetchErr) {
            const msg =
              fetchErr instanceof Error
                ? fetchErr.message
                : "Could not reach paid service.";
            await saveTransactionRecord({
              id: `fail_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              walletAddress,
              kind: "agent_payment",
              itemName: service.name,
              amountBaseUnits: defaultPriceUnits,
              amountDisplay: defaultPriceDisplay,
              status: "failed",
              createdAt: new Date().toISOString(),
              reason: msg,
            }).catch(() => {});
            return {
              status: "error" as const,
              serviceName: service.name,
              priceDisplay: defaultPriceDisplay,
              message: msg,
            };
          }
          if (initialRes.status !== 402) {
            const msg = `Expected HTTP 402 from ${service.name}, got HTTP ${initialRes.status}.`;
            await saveTransactionRecord({
              id: `fail_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              walletAddress,
              kind: "agent_payment",
              itemName: service.name,
              amountBaseUnits: defaultPriceUnits,
              amountDisplay: defaultPriceDisplay,
              status: "failed",
              createdAt: new Date().toISOString(),
              reason: msg,
            }).catch(() => {});
            return {
              status: "error" as const,
              serviceName: service.name,
              priceDisplay: defaultPriceDisplay,
              message: msg,
            };
          }
          const paymentRequiredJson = (await initialRes.json()) as {
            accepts?: Array<{
              scheme: string;
              network: string;
              amount: string;
              asset: string;
              payTo: string;
              maxTimeoutSeconds: number;
              extra?: Record<string, unknown>;
            }>;
          };
          const requirements = paymentRequiredJson.accepts?.[0];
          if (!requirements) {
            return {
              status: "error" as const,
              message: "Service did not return valid x402 payment requirements.",
            };
          }

          // 2. Validate price, payTo, asset, and network against server allowlist
          const merchant = getMerchantPublicKey();
          const allowlistCheck = validatePaymentRequirementAgainstAllowlist(
            {
              serviceId: service.id,
              network: requirements.network,
              asset: requirements.asset,
              payTo: requirements.payTo,
              amountBaseUnits: requirements.amount,
            },
            merchant,
          );
          if (!allowlistCheck.ok) {
            const reason =
              allowlistCheck.reason ?? "Failed allowlist verification.";
            await saveTransactionRecord({
              id: `fail_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              walletAddress,
              kind: "agent_payment",
              itemName: service.name,
              amountBaseUnits: requirements.amount,
              amountDisplay: formatUsdDisplay(BigInt(requirements.amount)),
              status: "failed",
              createdAt: new Date().toISOString(),
              reason,
            }).catch(() => {});
            return {
              status: "rejected" as const,
              serviceName: service.name,
              priceDisplay: formatUsdDisplay(BigInt(requirements.amount)),
              reason,
            };
          }

          const allowance = await readAgentAllowanceOnChain(
            walletAddress,
            rpcServer,
          );
          if (!allowance.enabled || allowance.ruleId === null) {
            const priceDisplay = formatUsdDisplay(BigInt(requirements.amount));
            const reason =
              "No active agent key and daily limit rule is set on this wallet yet.";
            await saveTransactionRecord({
              id: `blk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              walletAddress,
              kind: "agent_payment",
              itemName: service.name,
              amountBaseUnits: requirements.amount,
              amountDisplay: priceDisplay,
              status: "blocked",
              createdAt: new Date().toISOString(),
              reason,
              counterparty: merchant,
            }).catch(() => {});
            return {
              status: "blocked" as const,
              serviceId: service.id,
              serviceName: service.name,
              priceBaseUnits: requirements.amount,
              priceDisplay,
              errorCode: null,
              errorTitle: "Agent key not active",
              errorExplanation: reason,
              transactionHash: null,
            };
          }

          // 3. Build, sign with derived agent key, and re-simulate (smart account checks limit here!)
          const agentKeypair = deriveAgentKeypair(walletAddress);
          const signed = await buildAndSignSmartAccountX402Payment({
            smartAccountAddress: walletAddress,
            agentKeypair,
            contextRuleId: allowance.ruleId,
            requirements: buildPaymentRequirementsForService(
              service.id as ServiceId,
            ),
            rpcServer,
          });

          if (!signed.ok) {
            const priceDisplay = formatUsdDisplay(BigInt(requirements.amount));
            await saveTransactionRecord({
              id: `blk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              walletAddress,
              kind: "agent_payment",
              itemName: service.name,
              amountBaseUnits: requirements.amount,
              amountDisplay: priceDisplay,
              status: "blocked",
              createdAt: new Date().toISOString(),
              reason:
                signed.decodedError.code === 3221
                  ? "This would go over your daily limit."
                  : signed.decodedError.explanation,
              errorCode: signed.decodedError.code,
              counterparty: merchant,
            }).catch(() => {});
            return {
              status: "blocked" as const,
              serviceId: service.id,
              serviceName: service.name,
              priceBaseUnits: requirements.amount,
              priceDisplay,
              dailyLimitDisplay: formatUsdDisplay(BigInt(allowance.limitBaseUnits)),
              spentLast24hBaseUnits: allowance.spentInWindowBaseUnits,
              spentLast24hDisplay: formatUsdDisplay(
                BigInt(allowance.spentInWindowBaseUnits),
              ),
              remainingDisplay: formatUsdDisplay(
                BigInt(allowance.remainingBaseUnits),
              ),
              errorCode: signed.decodedError.code,
              errorTitle: signed.decodedError.title,
              errorExplanation: signed.decodedError.explanation,
              rawError: signed.rawError.slice(0, 240),
              transactionHash: null,
            };
          }

          // 4. Send signed payment header to the paid API (our facilitator verifies & settles)
          const encodedPayment = Buffer.from(
            JSON.stringify(signed.paymentPayload),
            "utf8",
          ).toString("base64");

          const paidRes = await fetch(serviceUrl, {
            cache: "no-store",
            headers: {
              "PAYMENT-SIGNATURE": encodedPayment,
              "X-PAYMENT": encodedPayment,
            },
          });

          const paidJson = (await paidRes.json()) as {
            data?: unknown;
            payment?: { transactionHash?: string };
            error?: string;
            detail?: string;
            reason?: string;
          };

          if (!paidRes.ok || !paidJson.payment?.transactionHash) {
            const priceDisplay = formatUsdDisplay(BigInt(requirements.amount));
            const reason =
              paidJson.detail ??
              paidJson.reason ??
              "Facilitator could not settle this payment.";
            await saveTransactionRecord({
              id: `fail_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              walletAddress,
              kind: "agent_payment",
              itemName: service.name,
              amountBaseUnits: requirements.amount,
              amountDisplay: priceDisplay,
              status: "failed",
              createdAt: new Date().toISOString(),
              reason,
              counterparty: merchant,
            }).catch(() => {});
            return {
              status: "error" as const,
              serviceId: service.id,
              serviceName: service.name,
              priceBaseUnits: requirements.amount,
              priceDisplay,
              errorCode: null,
              errorTitle: paidJson.error ?? "Settlement failed",
              message: reason,
              transactionHash: null,
            };
          }

          const paidUnits = BigInt(requirements.amount);
          const paidPriceDisplay = formatUsdDisplay(paidUnits);
          const postSpentUnits =
            BigInt(allowance.spentInWindowBaseUnits) + paidUnits;
          const limitUnits = BigInt(allowance.limitBaseUnits);
          const postRemainingUnits =
            limitUnits > postSpentUnits ? limitUnits - postSpentUnits : 0n;
          const postRemainingDisplay = formatUsdDisplay(postRemainingUnits);

          await saveTransactionRecord({
            id: paidJson.payment.transactionHash,
            walletAddress,
            kind: "agent_payment",
            itemName: service.name,
            amountBaseUnits: requirements.amount,
            amountDisplay: paidPriceDisplay,
            status: "approved",
            createdAt: new Date().toISOString(),
            txHash: paidJson.payment.transactionHash,
            counterparty: merchant,
          }).catch(() => {});

          return {
            status: "paid" as const,
            serviceId: service.id,
            serviceName: service.name,
            sampleDataLabel: service.sampleDataLabel,
            priceBaseUnits: requirements.amount,
            priceDisplay: paidPriceDisplay,
            remainingDisplay: postRemainingDisplay,
            transactionHash: paidJson.payment.transactionHash,
            steps: ["price_received", "signed", "settled", "data_delivered"],
            data: paidJson.data,
          };
        },
      }),

      request_limit_increase: tool({
        description:
          "Request the wallet owner to raise the 24-hour daily spending limit via passkey. Only call this after a purchase was blocked and the owner still wants the item.",
        inputSchema: z.object({
          new_limit: z.string().describe("Proposed new daily limit in USDC, e.g. '3.00'"),
          reason: z.string().describe("Short plain-English reason for the increase"),
          service_id: z
            .enum(["weather", "market-brief", "premium-report"])
            .optional(),
        }),
        execute: async ({ new_limit, reason, service_id }) => {
          const allowance = await readAgentAllowanceOnChain(
            walletAddress,
            rpcServer,
          );
          if (!allowance.enabled || allowance.ruleId === null) {
            return {
              status: "error" as const,
              message: "No active agent rule exists yet. Set a daily limit first.",
            };
          }

          const currentLimit = BigInt(allowance.limitBaseUnits);
          const spentInWindow = BigInt(allowance.spentInWindowBaseUnits);
          let requestedLimit: bigint;
          try {
            requestedLimit = parseUsdcToBaseUnits(new_limit);
          } catch {
            return {
              status: "error" as const,
              message: `Invalid limit amount "${new_limit}".`,
            };
          }

          const service = service_id ? getServiceById(service_id) : undefined;
          const priceUnits = service
            ? parseUsdcToBaseUnits(getServicePriceUsdc(service))
            : 0n;
          const minimumRequired = spentInWindow + priceUnits;
          const proposedLimit =
            requestedLimit < minimumRequired ? minimumRequired : requestedLimit;

          const approvalId = `appr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          const approvalObj = {
            id: approvalId,
            serviceId: service?.id ?? "custom",
            serviceName: service?.name ?? "Requested purchase",
            priceBaseUnits: priceUnits.toString(),
            priceDisplay: formatUsdDisplay(priceUnits),
            currentLimitBaseUnits: currentLimit.toString(),
            currentLimitDisplay: formatUsdDisplay(currentLimit),
            spentInWindowBaseUnits: spentInWindow.toString(),
            spentInWindowDisplay: formatUsdDisplay(spentInWindow),
            proposedLimitBaseUnits: proposedLimit.toString(),
            proposedLimitDisplay: formatUsdDisplay(proposedLimit),
            reason,
            ruleId: allowance.ruleId,
            createdAt: new Date().toISOString(),
          };

          await saveTransactionRecord({
            id: approvalId,
            walletAddress,
            kind: "limit_increase",
            itemName: `Limit increase (${approvalObj.serviceName})`,
            amountBaseUnits: proposedLimit.toString(),
            amountDisplay: approvalObj.proposedLimitDisplay,
            status: "blocked",
            createdAt: approvalObj.createdAt,
            reason,
            limitDecision: "pending",
            previousLimitDisplay: approvalObj.currentLimitDisplay,
            proposedLimitDisplay: approvalObj.proposedLimitDisplay,
          }).catch(() => {});

          return {
            status: "approval_required" as const,
            approval: approvalObj,
          };
        },
      }),
    },
  });

  return result.toUIMessageStreamResponse();
}
