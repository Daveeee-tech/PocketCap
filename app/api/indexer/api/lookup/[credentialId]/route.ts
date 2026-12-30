import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  Address,
  Keypair,
  StrKey,
  TransactionBuilder,
  hash,
  xdr,
} from "@stellar/stellar-sdk";
import { STELLAR_CONFIG } from "@/lib/config";
import { getRelaySecretKey } from "@/lib/stellar/env";
import { createRpcServer } from "@/lib/stellar/rpc";

export const runtime = "nodejs";
export const maxDuration = 30;

const DEFAULT_DEPLOYER_SEED = "openzeppelin-smart-account-kit";
const MERCURY_TESTNET_INDEXER =
  "https://testnet.mercurydata.app/rest/smart-account-indexer";

function deriveSmartAccountContractId(credentialIdBytes: Uint8Array): string {
  const deployerKp = Keypair.fromRawEd25519Seed(
    hash(Buffer.from(DEFAULT_DEPLOYER_SEED, "utf8")),
  );
  const preimage = xdr.HashIdPreimage.envelopeTypeContractId(
    new xdr.HashIdPreimageContractId({
      networkId: hash(Buffer.from(STELLAR_CONFIG.networkPassphrase, "utf8")),
      contractIdPreimage:
        xdr.ContractIdPreimage.contractIdPreimageFromAddress(
          new xdr.ContractIdPreimageFromAddress({
            address: Address.fromString(deployerKp.publicKey()).toScAddress(),
            salt: hash(Buffer.from(credentialIdBytes)),
          }),
        ),
    }),
  );
  return StrKey.encodeContract(hash(preimage.toXDR()));
}

function getHashBytes(val: unknown): Uint8Array | null {
  if (!val) return null;
  if (val instanceof Uint8Array) return val;
  if (typeof (val as { toBytes?: () => Uint8Array }).toBytes === "function") {
    return (val as { toBytes: () => Uint8Array }).toBytes();
  }
  return null;
}

/**
 * Schema-2 Smart Account Indexer lookup endpoint matching `smart-account-kit@0.11.1`'s
 * `IndexerClient` contract (`GET /api/indexer/api/lookup/:credentialId`).
 *
 * Resolves the real on-chain creation transaction hash and ledger from our Relay's
 * Horizon transaction history so users can always sign back in even if the public
 * Mercury Testnet indexer lags or has an incomplete birth claim.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ credentialId: string }> },
) {
  const { credentialId: rawParam } = await context.params;
  const normalizedId = rawParam.toLowerCase().replace(/^0x/, "").trim();

  if (!/^[0-9a-f]+$/.test(normalizedId) || normalizedId.length % 2 !== 0) {
    return NextResponse.json(
      { error: "Invalid hex credentialId." },
      { status: 400 },
    );
  }

  const credBytes = Buffer.from(normalizedId, "hex");
  const expectedSaltHex = crypto
    .createHash("sha256")
    .update(credBytes)
    .digest("hex");
  const derivedContractId = deriveSmartAccountContractId(credBytes);

  try {
    const server = createRpcServer();
    const latest = await server.getLatestLedger();
    let relayPub: string | null = null;
    try {
      relayPub = Keypair.fromSecret(getRelaySecretKey()).publicKey();
    } catch (envErr) {
      console.error("[api/indexer] Missing/invalid RELAY_SECRET_KEY, falling back to Mercury:", envErr);
    }

    // Scan our Relay's recent Horizon transactions to locate the real birth transaction
    const horizonRes = relayPub
      ? await fetch(
          `${STELLAR_CONFIG.horizonUrl}/accounts/${relayPub}/transactions?order=desc&limit=100`,
          { cache: "no-store" },
        )
      : null;

    if (horizonRes?.ok) {
      const horizonJson = (await horizonRes.json()) as {
        _embedded?: {
          records?: Array<{
            hash: string;
            ledger: number;
            successful: boolean;
            envelope_xdr: string;
          }>;
        };
      };

      const records = horizonJson._embedded?.records ?? [];
      for (const rec of records) {
        if (!rec.successful || !rec.envelope_xdr) continue;
        try {
          const parsed = TransactionBuilder.fromXDR(
            rec.envelope_xdr,
            STELLAR_CONFIG.networkPassphrase,
          );
          const ops = "operations" in parsed ? parsed.operations : [];
          for (const op of ops) {
            if (op.type !== "invokeHostFunction") continue;
            const func = op.func;
            if (func.type !== "hostFunctionTypeCreateContractV2") continue;
            const preimage = func.createContractV2.contractIdPreimage;
            if (preimage.type !== "contractIdPreimageFromAddress") continue;

            const saltBytes = getHashBytes(preimage.fromAddress.salt);
            if (!saltBytes) continue;
            const saltHex = Buffer.from(saltBytes).toString("hex");
            if (saltHex !== expectedSaltHex) continue;

            const exec = func.createContractV2.executable;
            const wasmBytes =
              exec.type === "contractExecutableWasm"
                ? getHashBytes(exec.wasmHash)
                : null;
            const birthWasmHash = wasmBytes
              ? Buffer.from(wasmBytes).toString("hex").toLowerCase()
              : STELLAR_CONFIG.accountWasmHash.toLowerCase();

            return NextResponse.json({
              schema: 2,
              complete: true,
              indexed_through_ledger: Math.max(latest.sequence, rec.ledger),
              credentialId: normalizedId,
              count: 1,
              contracts: [
                {
                  contract_id: derivedContractId,
                  birth_wasm_hash: birthWasmHash,
                  creation_transaction_hash: rec.hash.toLowerCase(),
                  creation_ledger: rec.ledger,
                  current_wasm_hash: birthWasmHash,
                  derived_address: true,
                  collision: false,
                  incomplete: false,
                },
              ],
            });
          }
        } catch {
          // Skip unparseable transaction envelope
        }
      }
    }

    // Fallback to Mercury public Testnet indexer for wallets deployed externally
    const fallbackRes = await fetch(
      `${MERCURY_TESTNET_INDEXER}/api/lookup/${normalizedId}`,
      { cache: "no-store" },
    );
    if (fallbackRes.ok) {
      const data = await fallbackRes.json();
      return NextResponse.json(data);
    }

    return NextResponse.json({
      schema: 2,
      complete: true,
      indexed_through_ledger: latest.sequence,
      credentialId: normalizedId,
      count: 0,
      contracts: [],
    });
  } catch (error) {
    console.error("[api/indexer] Lookup failed:", error);
    return NextResponse.json(
      {
        error: "Could not look up your wallet on Stellar Testnet right now. Please try again.",
      },
      { status: 500 },
    );
  }
}
