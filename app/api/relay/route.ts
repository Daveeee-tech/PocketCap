import { NextResponse } from "next/server";
import {
  Address,
  BASE_FEE,
  Keypair,
  Operation,
  TransactionBuilder,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";
import { STELLAR_CONFIG } from "@/lib/config";
import { getRelaySecretKey } from "@/lib/stellar/env";
import { createRpcServer } from "@/lib/stellar/rpc";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { readSessionFromRequest } from "@/lib/wallet/session";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Fee-sponsoring relay matching `smart-account-kit`'s `RelayerClient` contract:
 * Accepts `{ func: base64, auth: base64[] }` (or `{ xdr: base64 }`).
 * Returns `{ success: true, hash, status }` or `{ success: false, errorCode, message }`.
 */
export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`relay:${ip}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        success: false,
        errorCode: "RATE_LIMITED",
        message: `Too many relay requests. Try again in ${rl.retryAfterSeconds}s.`,
      },
      { status: 429 },
    );
  }

  let body: { func?: string; auth?: string[]; xdr?: string };
  try {
    body = (await request.json()) as { func?: string; auth?: string[]; xdr?: string };
  } catch {
    return NextResponse.json(
      { success: false, errorCode: "INVALID_PARAMS", message: "Invalid JSON body." },
      { status: 400 },
    );
  }

  try {
    const server = createRpcServer();
    const networkPassphrase = STELLAR_CONFIG.networkPassphrase;
    const relayKp = Keypair.fromSecret(getRelaySecretKey());
    let txToSend: ReturnType<TransactionBuilder["build"]> | ReturnType<typeof TransactionBuilder.buildFeeBumpTransaction>;

    if (typeof body.func === "string" && Array.isArray(body.auth)) {
      const hostFunc = xdr.HostFunction.fromXDR(body.func, "base64");
      const isCreate = hostFunc.type === "hostFunctionTypeCreateContractV2";

      if (isCreate) {
        // Verify wallet creation uses our approved v0.8.0 smart account WASM hash
        const exec = hostFunc.createContractV2.executable;
        const rawHash =
          exec.type === "contractExecutableWasm"
            ? typeof (exec.wasmHash as { toBytes?: () => Uint8Array }).toBytes === "function"
              ? (exec.wasmHash as { toBytes: () => Uint8Array }).toBytes()
              : (exec.wasmHash as unknown as Uint8Array)
            : null;
        const hashHex = rawHash
          ? Buffer.from(rawHash).toString("hex").toLowerCase()
          : "";
        if (hashHex !== STELLAR_CONFIG.accountWasmHash.toLowerCase()) {
          return NextResponse.json(
            {
              success: false,
              errorCode: "UNAUTHORIZED",
              message: "Relay only sponsors PocketCap smart account deployments.",
            },
            { status: 403 },
          );
        }
      }

      const authEntries = body.auth.map((entryB64) =>
        xdr.SorobanAuthorizationEntry.fromXDR(entryB64, "base64"),
      );

      if (!isCreate) {
        const session = readSessionFromRequest(request);
        if (!session) {
          return NextResponse.json(
            {
              success: false,
              errorCode: "UNAUTHORIZED",
              message: "Sign in with your passkey first.",
            },
            { status: 401 },
          );
        }
        // Enforce caller-wallet scoping:
        // 1. Every address-based auth entry must belong to the signed-in wallet.
        // 2. The invoked contract must be the signed-in wallet, USDC, or the spending-limit policy.
        const allowedTargets = new Set<string>([
          session.walletAddress,
          STELLAR_CONFIG.usdcContractId,
          STELLAR_CONFIG.spendingLimitPolicyAddress,
        ]);
        const targetContract =
          hostFunc.type === "hostFunctionTypeInvokeContract"
            ? Address.fromScAddress(
                hostFunc.invokeContract.contractAddress,
              ).toString()
            : "";

        const addressAuths: string[] = [];
        for (const entry of authEntries) {
          if (entry.credentials.type === "sorobanCredentialsAddress") {
            addressAuths.push(
              Address.fromScAddress(
                entry.credentials.address.address,
              ).toString(),
            );
          }
        }

        const allAuthsMatchCaller = addressAuths.every(
          (addr) => addr === session.walletAddress,
        );
        const hasCallerAuthOrTarget =
          addressAuths.includes(session.walletAddress) ||
          targetContract === session.walletAddress;
        const targetAllowed = allowedTargets.has(targetContract);

        if (!targetAllowed || !allAuthsMatchCaller || !hasCallerAuthOrTarget) {
          return NextResponse.json(
            {
              success: false,
              errorCode: "UNAUTHORIZED",
              message:
                "Relay only sponsors smart-account calls authorized by your signed-in wallet.",
            },
            { status: 403 },
          );
        }
      }
      const relayAccount = await server.getAccount(relayKp.publicKey());
      const draft = new TransactionBuilder(relayAccount, {
        fee: BASE_FEE,
        networkPassphrase,
      })
        .addOperation(
          Operation.invokeHostFunction({
            func: hostFunc,
            auth: authEntries,
          }),
        )
        .setTimeout(30)
        .build();

      const sim = await server.simulateTransaction(draft);
      if (!rpc.Api.isSimulationSuccess(sim)) {
        const errText = rpc.Api.isSimulationError(sim) ? sim.error : "Simulation failed";
        return NextResponse.json(
          {
            success: false,
            errorCode: "SIMULATION_FAILED",
            message: errText,
          },
          { status: 400 },
        );
      }

      const assembled = rpc.assembleTransaction(draft, sim).build();
      assembled.sign(relayKp);
      txToSend = assembled;
    } else if (typeof body.xdr === "string") {
      const session = readSessionFromRequest(request);
      if (!session) {
        return NextResponse.json(
          {
            success: false,
            errorCode: "UNAUTHORIZED",
            message: "Sign in with your passkey first.",
          },
          { status: 401 },
        );
      }
      const inner = TransactionBuilder.fromXdr(body.xdr, networkPassphrase);
      if (!("operations" in inner)) {
        return NextResponse.json(
          { success: false, errorCode: "INVALID_XDR", message: "Expected an inner transaction." },
          { status: 400 },
        );
      }
      // Enforce caller-wallet scoping on fee-bump transactions too
      const ops = inner.operations;
      const validCallerOps =
        ops.length > 0 &&
        ops.every((op) => {
          if (op.type !== "invokeHostFunction" || !("auth" in op) || !Array.isArray(op.auth)) {
            return false;
          }
          if (op.auth.length === 0) return false;
          return op.auth.every((entry) => {
            if (entry.credentials.type !== "sorobanCredentialsAddress") {
              return false;
            }
            const addrStr = Address.fromScAddress(
              entry.credentials.address.address,
            ).toString();
            return addrStr === session.walletAddress;
          });
        });
      if (!validCallerOps) {
        return NextResponse.json(
          {
            success: false,
            errorCode: "UNAUTHORIZED",
            message:
              "Relay only sponsors fee-bumps authorized by your signed-in wallet.",
          },
          { status: 403 },
        );
      }
      const feeBump = TransactionBuilder.buildFeeBumpTransaction(
        relayKp.publicKey(),
        "1000000",
        inner as Parameters<typeof TransactionBuilder.buildFeeBumpTransaction>[2],
        networkPassphrase,
      );
      feeBump.sign(relayKp);
      txToSend = feeBump;
    } else {
      return NextResponse.json(
        {
          success: false,
          errorCode: "INVALID_PARAMS",
          message: "Provide either { func, auth } or { xdr }.",
        },
        { status: 400 },
      );
    }

    const sendResult = await server.sendTransaction(txToSend);
    if (sendResult.status !== "PENDING") {
      return NextResponse.json(
        {
          success: false,
          errorCode: "ONCHAIN_FAILED",
          message: `Network rejected transaction (${sendResult.status}).`,
        },
        { status: 400 },
      );
    }

    // Wait briefly for confirmation so the caller receives a confirmed hash when possible
    let status = "PENDING";
    for (let i = 0; i < 20; i++) {
      const txResult = await server.getTransaction(sendResult.hash);
      if (txResult.status === "SUCCESS") {
        status = "SUCCESS";
        break;
      }
      if (txResult.status === "FAILED") {
        return NextResponse.json(
          {
            success: false,
            errorCode: "ONCHAIN_FAILED",
            message: `Transaction ${sendResult.hash} failed on-chain.`,
            data: { hash: sendResult.hash },
          },
          { status: 400 },
        );
      }
      await new Promise((r) => setTimeout(r, 1000));
    }

    return NextResponse.json({
      success: true,
      data: {
        hash: sendResult.hash,
        transactionId: sendResult.hash,
        status,
      },
    });
  } catch (error) {
    const rawMsg =
      error instanceof Error ? error.message : "Unknown relay error";
    console.error("[api/relay] Submission failed:", rawMsg, error);
    const isConfigError =
      /Missing required server environment variable|secret|invalid encoded string/i.test(
        rawMsg,
      );
    return NextResponse.json(
      {
        success: false,
        errorCode: isConfigError ? "SERVER_NOT_CONFIGURED" : "ONCHAIN_FAILED",
        message: isConfigError
          ? "PocketCap's Testnet fee sponsor isn't configured on this server yet. Please check your Vercel environment variables and try again."
          : "Could not submit your transaction to Stellar Testnet right now. Please try again in a moment.",
      },
      { status: isConfigError ? 503 : 500 },
    );
  }
}
