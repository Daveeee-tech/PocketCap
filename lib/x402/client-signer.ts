import {
  Account,
  Address,
  BASE_FEE,
  Contract,
  Keypair,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";
import type { PaymentPayload, PaymentRequirements } from "@x402/core/types";
import {
  Ed25519Signer,
  KNOWN_AUTH_DIGEST_SCHEMES,
  signAuthEntryWithSigners,
} from "smart-account-kit";
import { STELLAR_CONFIG } from "@/lib/config";
import { decodeSmartAccountError, type DecodedContractError } from "@/lib/stellar/errors";
import { createRpcServer } from "@/lib/stellar/rpc";

export interface BuildSmartAccountX402Input {
  smartAccountAddress: string;
  accountWasmHash?: string;
  agentKeypair: Keypair;
  contextRuleId: number;
  requirements: PaymentRequirements;
  /** Number of ledgers until the auth entry expires (keep <= 11 for @x402/stellar 60s max). */
  expirationOffsetLedgers?: number;
  rpcServer?: rpc.Server;
}

export type BuildSmartAccountX402Result =
  | {
      ok: true;
      paymentPayload: PaymentPayload;
      expirationLedger: number;
      minResourceFeeStroops: number;
      txXdr: string;
    }
  | {
      ok: false;
      decodedError: DecodedContractError;
      rawError: string;
    };

/**
 * Builds, signs with the agent's Ed25519 key (scoped to `contextRuleId`),
 * and re-simulates an x402 USDC transfer from a smart account.
 *
 * IMPORTANT: Never pre-refuses payments over the limit. The smart account's
 * on-chain `spending_limit` policy runs during re-simulation and returns the
 * real contract error (e.g. #3221 spending limit exceeded, #3223 disallowed fn).
 */
export async function buildAndSignSmartAccountX402Payment(
  input: BuildSmartAccountX402Input,
): Promise<BuildSmartAccountX402Result> {
  const server = input.rpcServer ?? createRpcServer();
  const networkPassphrase = STELLAR_CONFIG.networkPassphrase;
  const wasmHash = (input.accountWasmHash ?? STELLAR_CONFIG.accountWasmHash).toLowerCase();
  const authDigestScheme = KNOWN_AUTH_DIGEST_SCHEMES[wasmHash];
  if (!authDigestScheme) {
    return {
      ok: false,
      rawError: `Unknown auth digest scheme for smart account WASM hash ${wasmHash}`,
      decodedError: decodeSmartAccountError(
        `Unknown auth digest scheme for smart account WASM hash ${wasmHash}`,
      ),
    };
  }

  try {
    const amount = BigInt(input.requirements.amount);
    const placeholderSource = new Account(
      "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF",
      "0",
    );
    const token = new Contract(input.requirements.asset);
    const rawTx = new TransactionBuilder(placeholderSource, {
      fee: BASE_FEE,
      networkPassphrase,
    })
      .addOperation(
        token.call(
          "transfer",
          new Address(input.smartAccountAddress).toScVal(),
          new Address(input.requirements.payTo).toScVal(),
          nativeToScVal(amount, { type: "i128" }),
        ),
      )
      .setTimeout(60)
      .build();

    const firstSim = await server.simulateTransaction(rawTx);
    if (!rpc.Api.isSimulationSuccess(firstSim)) {
      const errMsg = rpc.Api.isSimulationError(firstSim)
        ? firstSim.error
        : "Initial transfer simulation failed";
      return {
        ok: false,
        rawError: errMsg,
        decodedError: decodeSmartAccountError(errMsg),
      };
    }

    const latestLedger = firstSim.latestLedger;
    const expirationOffset = input.expirationOffsetLedgers ?? 10;
    const expirationLedger = latestLedger + expirationOffset;

    const authEntries = firstSim.result?.auth ?? [];
    if (authEntries.length === 0) {
      const errMsg = "Simulation returned no authorization entries for the smart account.";
      return {
        ok: false,
        rawError: errMsg,
        decodedError: decodeSmartAccountError(errMsg),
      };
    }

    const agentSigner = new Ed25519Signer(
      input.agentKeypair,
      STELLAR_CONFIG.ed25519VerifierAddress,
    );

    const signedAuthEntries: xdr.SorobanAuthorizationEntry[] = [];
    for (const entry of authEntries) {
      const signed = await signAuthEntryWithSigners(entry, [agentSigner], {
        networkPassphrase,
        authDigestScheme,
        contextRuleIds: [input.contextRuleId],
        expiration: expirationLedger,
      });
      signedAuthEntries.push(signed);
    }

    const invokeOp = rawTx.operations[0] as Operation.InvokeHostFunction;
    const txWithAuth = new TransactionBuilder(placeholderSource, {
      fee: BASE_FEE,
      networkPassphrase,
    })
      .addOperation(
        Operation.invokeHostFunction({
          func: invokeOp.func,
          auth: signedAuthEntries,
        }),
      )
      .setTimeout(60)
      .build();

    // Re-simulate with signed auth: smart account executes __check_auth + spending_limit policy here!
    const finalSim = await server.simulateTransaction(txWithAuth);
    if (!rpc.Api.isSimulationSuccess(finalSim)) {
      const baseErr = rpc.Api.isSimulationError(finalSim)
        ? finalSim.error
        : "Smart account rejected payment during simulation";
      const eventDiagnostics =
        rpc.Api.isSimulationError(finalSim) && Array.isArray(finalSim.events)
          ? finalSim.events.map((ev) => ev.toXDR("base64")).join(" ")
          : "";
      const eventText =
        rpc.Api.isSimulationError(finalSim) && Array.isArray(finalSim.events)
          ? finalSim.events
              .map((ev) => {
                try {
                  return JSON.stringify(ev.event.body.v0.data);
                } catch {
                  return "";
                }
              })
              .join(" ")
          : "";
      const combined = `${baseErr} ${eventText} ${eventDiagnostics}`;
      // Also check decoded contract error directly from diagnostic events
      let detectedCode: number | null = null;
      if (rpc.Api.isSimulationError(finalSim) && Array.isArray(finalSim.events)) {
        for (const ev of finalSim.events) {
          try {
            const data = ev.event.body.v0.data;
            if (data.type === "scvError" && data.error.type === "sceContract") {
              detectedCode = data.error.contractCode;
              break;
            }
            if (data.type === "scvVec" && Array.isArray(data.vec)) {
              for (const item of data.vec) {
                if (item.type === "scvError" && item.error.type === "sceContract") {
                  detectedCode = item.error.contractCode;
                  break;
                }
              }
            }
          } catch {
            // ignore non-contract diagnostic events
          }
          if (detectedCode !== null) break;
        }
      }
      const rawError =
        detectedCode !== null
          ? `${baseErr} (Error(Contract, #${detectedCode}))`
          : baseErr;
      return {
        ok: false,
        rawError,
        decodedError: decodeSmartAccountError(
          detectedCode !== null ? `Error(Contract, #${detectedCode})` : combined,
        ),
      };
    }

    const assembled = rpc.assembleTransaction(txWithAuth, finalSim).build();
    const txXdr = assembled.toXdr();

    const paymentPayload: PaymentPayload = {
      x402Version: 2,
      accepted: input.requirements,
      payload: {
        transaction: txXdr,
      },
    };

    return {
      ok: true,
      paymentPayload,
      expirationLedger,
      minResourceFeeStroops: Number.parseInt(finalSim.minResourceFee, 10),
      txXdr,
    };
  } catch (error) {
    const rawError = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      rawError,
      decodedError: decodeSmartAccountError(rawError),
    };
  }
}
