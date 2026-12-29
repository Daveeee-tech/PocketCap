/**
 * Server-only environment getters. Never import this file from client components.
 */

function requireEnv(name: string): string {
  const raw = process.env[name]?.trim();
  const value = raw?.replace(/^['"]|['"]$/g, "").trim();
  if (!value) {
    throw new Error(`Missing required server environment variable: ${name}`);
  }
  return value;
}

export function getRelaySecretKey(): string {
  return requireEnv("RELAY_SECRET_KEY");
}

export function getFacilitatorSecretKey(): string {
  return requireEnv("FACILITATOR_SECRET_KEY");
}

export function getTreasurySecretKey(): string {
  return requireEnv("TREASURY_SECRET_KEY");
}

export function getMerchantPublicKey(): string {
  return requireEnv("MERCHANT_PUBLIC_KEY");
}

export function getAgentMasterSecret(): string {
  return requireEnv("AGENT_MASTER_SECRET");
}

export function getSessionSecret(): string {
  return requireEnv("SESSION_SECRET");
}

export function getX402MaxFeeStroops(): number {
  const raw = process.env.X402_MAX_FEE_STROOPS?.trim();
  if (!raw) return 1_000_000;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1_000_000;
}

export function getX402ColdFeeCapStroops(): number {
  const raw = process.env.X402_COLD_FEE_CAP_STROOPS?.trim();
  if (!raw) return 6_500_000;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 6_500_000;
}
