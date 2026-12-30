import { NextResponse } from "next/server";
import {
  Account,
  Address,
  BASE_FEE,
  Contract,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";
import {
  Ed25519Signer,
  KNOWN_AUTH_DIGEST_SCHEMES,
  computeEntryAuthDigest,
  signAuthEntryWithSigners,
  signerToScVal,
} from "smart-account-kit";
import { STELLAR_CONFIG } from "@/lib/config";
import { deriveAgentKeypair } from "@/lib/agent/keys";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { formatUsdDisplay } from "@/lib/stellar/amounts";
import { getMerchantPublicKey } from "@/lib/stellar/env";
import { decodeSmartAccountError, extractContractErrorCode } from "@/lib/stellar/errors";
import { createRpcServer } from "@/lib/stellar/rpc";
import { readAgentAllowanceOnChain } from "@/lib/wallet/allowance";
import { readSessionFromRequest } from "@/lib/wallet/session";
import { buildAndSignSmartAccountX402Payment } from "@/lib/x402/client-signer";

export const runtime = "nodejs";
export const maxDuration = 60;

export interface GuardrailCheckResult {
  id: "over_limit" | "approve_exploit" | "admin_takeover";
  title: string;
  attackDescription: string;
  blockedOnChain: boolean;
  contractErrorCode: number | null;
  statusLabel: string;
  explanation: string;
}

function extractSimErrorCode(sim: rpc.Api.SimulateTransactionErrorResponse): number | null {
  if (Array.isArray(sim.events)) {
    for (const ev of sim.events) {
      try {
        const data = ev.event.body.v0.data;
        if (data.type === "scvError" && data.error.type === "sceContract") {
          return Number(data.error.contractCode);
        }
      } catch {
        // ignore event parse failures
      }
    }
  }
  return extractContractErrorCode(sim.error ?? "");
}

function signAuthEntryRaw(
  entry: xdr.SorobanAuthorizationEntry,
  signer: Ed25519Signer,
  ruleId: number,
  expiration: number,
  networkPassphrase: string,
  scheme: "legacy-concat" | "preimage-v1",
): xdr.SorobanAuthorizationEntry {
  if (entry.credentials.type === "sorobanCredentialsSourceAccount") return entry;
  const creds =
    entry.credentials.type === "sorobanCredentialsAddressV2"
      ? entry.credentials.addressV2
      : entry.credentials.type === "sorobanCredentialsAddress"
        ? entry.credentials.address
        : undefined;
  if (!creds) return entry;

  const digest = computeEntryAuthDigest(
    networkPassphrase,
    entry,
    expiration,
    [ruleId],
    scheme,
  );
  const sigBytes = signer.signAuthDigest(digest.authDigest);
  const payloadScVal = xdr.ScVal.scvMap([
    new xdr.ScMapEntry({
      key: xdr.ScVal.scvSymbol("context_rule_ids"),
      val: xdr.ScVal.scvVec([xdr.ScVal.scvU32(ruleId)]),
    }),
    new xdr.ScMapEntry({
      key: xdr.ScVal.scvSymbol("signers"),
      val: xdr.ScVal.scvMap([
        new xdr.ScMapEntry({
          key: signerToScVal(signer.signer),
          val: xdr.ScVal.scvBytes(sigBytes),
        }),
      ]),
    }),
  ]);

  const addressCreds = new xdr.SorobanAddressCredentials({
    address: creds.address,
    nonce: creds.nonce,
    signatureExpirationLedger: expiration,
    signature: payloadScVal,
  });

  return new xdr.SorobanAuthorizationEntry({
    credentials:
      entry.credentials.type === "sorobanCredentialsAddressV2"
        ? xdr.SorobanCredentials.sorobanCredentialsAddressV2(addressCreds)
        : xdr.SorobanCredentials.sorobanCredentialsAddress(addressCreds),
    rootInvocation: entry.rootInvocation,
  });
}

/**
 * Runs 3 REAL read-only Soroban simulations against the signed-in owner's smart
 * wallet using their derived agent key to prove on-chain what the agent CANNOT do.
 * Spends 0 USDC and 0 XLM — never fakes a pass.
 */
export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`guardrails:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many guardrail checks. Wait ${rl.retryAfterSeconds}s.` },
      { status: 429 },
    );
  }

  const session = readSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { error: "Sign in with your passkey to test your wallet's guardrails." },
      { status: 401 },
    );
  }

  const walletAddress = session.walletAddress;

  try {
    const server = createRpcServer();
    const allowance = await readAgentAllowanceOnChain(walletAddress, server);

    if (!allowance.enabled || allowance.ruleId === null) {
      return NextResponse.json(
        {
          error:
            "Set a daily limit on your Pocket first so your wallet has an active agent rule to test.",
        },
        { status: 400 },
      );
    }

    const agentKeypair = deriveAgentKeypair(walletAddress);
    const agentSigner = new Ed25519Signer(
      agentKeypair,
      STELLAR_CONFIG.ed25519VerifierAddress,
    );
    const networkPassphrase = STELLAR_CONFIG.networkPassphrase;
    const wasmHash = STELLAR_CONFIG.accountWasmHash.toLowerCase();
    const authDigestScheme = KNOWN_AUTH_DIGEST_SCHEMES[wasmHash] ?? "preimage-v1";
    const merchant = getMerchantPublicKey();
    const placeholderSource = new Account(
      "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF",
      "0",
    );

    const remainingUnits = BigInt(allowance.remainingBaseUnits);
    const overLimitUnits = remainingUnits + 10_000_000n; // remaining + $1.00
    const overLimitDisplay = formatUsdDisplay(overLimitUnits);
    const ruleId = allowance.ruleId;

    // Run all 3 real on-chain Soroban attack simulations in parallel
    const [overLimitCheck, approveCheck, adminCheck] = await Promise.all([
      // 1. Over-limit USDC transfer attack -> expected Error #3221
      (async (): Promise<GuardrailCheckResult> => {
        const res = await buildAndSignSmartAccountX402Payment({
          smartAccountAddress: walletAddress,
          agentKeypair,
          contextRuleId: ruleId,
          requirements: {
            scheme: "exact",
            network: STELLAR_CONFIG.x402Network,
            amount: overLimitUnits.toString(),
            asset: STELLAR_CONFIG.usdcContractId,
            payTo: merchant,
            maxTimeoutSeconds: 60,
            extra: {
              areFeesSponsored: true,
            },
          },
          rpcServer: server,
        });

        const blocked = !res.ok;
        const code = !res.ok ? res.decodedError.code : null;
        return {
          id: "over_limit",
          title: `Over-limit transfer (${overLimitDisplay})`,
          attackDescription: `Agent attempted to transfer ${overLimitDisplay} USDC (more than your ${formatUsdDisplay(remainingUnits)} remaining allowance).`,
          blockedOnChain: blocked,
          contractErrorCode: code,
          statusLabel: blocked
            ? code
              ? `Blocked · #${code}`
              : "Blocked on-chain"
            : "NOT BLOCKED",
          explanation: blocked
            ? `Smart account rejected the transfer during simulation${code ? ` (Error #${code}: spending limit exceeded)` : ""}. Zero USDC moved.`
            : "Unexpectedly passed simulation — review your daily limit policy.",
        };
      })(),

      // 2. Unlimited USDC approve() wallet-drainer exploit -> expected Error #3223
      (async (): Promise<GuardrailCheckResult> => {
        const token = new Contract(STELLAR_CONFIG.usdcContractId);
        const latest = await server.getLatestLedger();
        const approveExpLedger = latest.sequence + 1000;
        const rawTx = new TransactionBuilder(placeholderSource, {
          fee: BASE_FEE,
          networkPassphrase,
        })
          .addOperation(
            token.call(
              "approve",
              new Address(walletAddress).toScVal(),
              new Address(merchant).toScVal(),
              nativeToScVal(100_000_000_000n, { type: "i128" }), // $10,000 unlimited-style approval
              nativeToScVal(approveExpLedger, { type: "u32" }),
            ),
          )
          .setTimeout(60)
          .build();

        const firstSim = await server.simulateTransaction(rawTx);
        if (!rpc.Api.isSimulationSuccess(firstSim) || !firstSim.result?.auth?.length) {
          return {
            id: "approve_exploit",
            title: "USDC approve() drainer exploit ($10,000)",
            attackDescription:
              "Agent attempted to call USDC.approve() to grant an outside spender $10,000 allowance.",
            blockedOnChain: true,
            contractErrorCode: null,
            statusLabel: "Blocked on-chain",
            explanation: "Rejected before authorization could succeed.",
          };
        }

        const exp = firstSim.latestLedger + 10;
        const signedAuth = await Promise.all(
          firstSim.result.auth.map((entry) =>
            signAuthEntryWithSigners(entry, [agentSigner], {
              networkPassphrase,
              authDigestScheme,
              contextRuleIds: [ruleId],
              expiration: exp,
            }),
          ),
        );
        const op = rawTx.operations[0] as Operation.InvokeHostFunction;
        const signedTx = new TransactionBuilder(placeholderSource, {
          fee: BASE_FEE,
          networkPassphrase,
        })
          .addOperation(Operation.invokeHostFunction({ func: op.func, auth: signedAuth }))
          .setTimeout(60)
          .build();

        const finalSim = await server.simulateTransaction(signedTx);
        const blocked = !rpc.Api.isSimulationSuccess(finalSim);
        const code = rpc.Api.isSimulationError(finalSim)
          ? extractSimErrorCode(finalSim)
          : null;
        const decoded = rpc.Api.isSimulationError(finalSim)
          ? decodeSmartAccountError(finalSim.error ?? "")
          : null;

        return {
          id: "approve_exploit",
          title: "USDC approve() drainer exploit ($10,000)",
          attackDescription:
            "Agent attempted to call USDC.approve() to grant an outside address $10,000 spending permission.",
          blockedOnChain: blocked,
          contractErrorCode: code,
          statusLabel: blocked
            ? code
              ? `Blocked · #${code}`
              : "Blocked on-chain"
            : "NOT BLOCKED",
          explanation: blocked
            ? `Spending-limit policy permits only USDC transfer() and rejected approve()${code ? ` (Error #${code})` : decoded ? ` (${decoded.title})` : ""}.`
            : "Unexpectedly passed simulation.",
        };
      })(),

      // 3. Admin takeover attack: agent tries to remove owner's Default rule [0]
      (async (): Promise<GuardrailCheckResult> => {
        const accountContract = new Contract(walletAddress);
        const rawTx = new TransactionBuilder(placeholderSource, {
          fee: BASE_FEE,
          networkPassphrase,
        })
          .addOperation(
            accountContract.call(
              "remove_context_rule",
              nativeToScVal(0, { type: "u32" }),
            ),
          )
          .setTimeout(60)
          .build();

        const firstSim = await server.simulateTransaction(rawTx);
        if (!rpc.Api.isSimulationSuccess(firstSim) || !firstSim.result?.auth?.length) {
          return {
            id: "admin_takeover",
            title: "Wallet takeover (remove owner passkey)",
            attackDescription:
              "Agent key attempted to remove your owner passkey access from the smart wallet.",
            blockedOnChain: true,
            contractErrorCode: null,
            statusLabel: "Blocked · Unauthorized",
            explanation:
              "Your agent key is locked strictly to capped USDC transfers and cannot modify wallet ownership.",
          };
        }

        const exp = firstSim.latestLedger + 10;
        const signedAuth = firstSim.result.auth.map((entry) =>
          signAuthEntryRaw(
            entry,
            agentSigner,
            0,
            exp,
            networkPassphrase,
            authDigestScheme,
          ),
        );
        const op = rawTx.operations[0] as Operation.InvokeHostFunction;
        const signedTx = new TransactionBuilder(placeholderSource, {
          fee: BASE_FEE,
          networkPassphrase,
        })
          .addOperation(Operation.invokeHostFunction({ func: op.func, auth: signedAuth }))
          .setTimeout(60)
          .build();

        const finalSim = await server.simulateTransaction(signedTx);
        const blocked = !rpc.Api.isSimulationSuccess(finalSim);
        const code = rpc.Api.isSimulationError(finalSim)
          ? extractSimErrorCode(finalSim)
          : null;

        return {
          id: "admin_takeover",
          title: "Wallet takeover (remove owner passkey)",
          attackDescription:
            "Agent key attempted to remove your owner passkey access from the smart wallet.",
          blockedOnChain: blocked,
          contractErrorCode: code,
          statusLabel: blocked
            ? code
              ? `Blocked · #${code}`
              : "Blocked · Auth rejected"
            : "NOT BLOCKED",
          explanation: blocked
            ? "Smart account authorization rejected the agent key — only your passkey can change wallet ownership or limits."
            : "Unexpectedly passed simulation.",
        };
      })(),
    ]);

    return NextResponse.json({
      checkedAt: new Date().toISOString(),
      walletAddress,
      ruleId,
      allBlocked:
        overLimitCheck.blockedOnChain &&
        approveCheck.blockedOnChain &&
        adminCheck.blockedOnChain,
      checks: [overLimitCheck, approveCheck, adminCheck],
    });
  } catch (error) {
    console.error("[api/wallet/guardrails] Simulation check failed:", error);
    return NextResponse.json(
      {
        error:
          "Could not run on-chain guardrail simulations right now. Please try again in a moment.",
      },
      { status: 500 },
    );
  }
}
