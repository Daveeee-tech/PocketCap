import crypto from "node:crypto";
import { Keypair } from "@stellar/stellar-sdk";
import { getAgentMasterSecret } from "@/lib/stellar/env";

/**
 * Deterministic server-side agent key derivation (HMAC-SHA256).
 * One unique Ed25519 keypair per smart-account wallet address — no key database needed.
 * NEVER log or return the secret key / seed.
 */
export function deriveAgentKeypair(walletAddress: string): Keypair {
  const secret = getAgentMasterSecret();
  const seed = crypto
    .createHmac("sha256", secret)
    .update(`pocketcap:agent:v1:${walletAddress.trim()}`)
    .digest();
  return Keypair.fromRawEd25519Seed(seed);
}

/** Public-only view safe to return to the client when adding/checking the agent rule. */
export function deriveAgentPublicKey(walletAddress: string): string {
  return deriveAgentKeypair(walletAddress).publicKey();
}
