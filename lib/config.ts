/**
 * Single source of truth for PocketCap product configuration,
 * verified Stellar Testnet contract IDs (stellar-accounts v0.8.0),
 * and allowlisted demo services.
 */

export const APP_CONFIG = {
  /** Working product name — change here to rename everywhere. */
  name: "PocketCap",
  tagline: "Give your agent an allowance, not your keys.",
  networkLabel: "Stellar Testnet",
  testnetDisclaimer: "Testnet only, no real money.",
  agentRuleName: "pocketcap-agent", // 15 bytes (max 20 bytes on-chain)
  /** Rolling 24-hour window in ledgers (~5s per ledger). */
  rollingWindowLedgers: 17_280,
  /** Optional default expiry when creating an agent key (7 days). */
  defaultExpiryLedgers: 17_280 * 7,
  usdcDecimals: 7,
  usdcAssetCode: "USDC",
  /** Explorer base URL for Stellar Testnet. */
  explorerBaseUrl: "https://stellar.expert/explorer/testnet",
  /** Max AI tool steps per chat turn. */
  maxAgentSteps: 6,
  /** Spending limit presets in whole USDC. */
  limitPresetsUsdc: [1, 5, 10] as const,
} as const;

function envOr(value: string | undefined, fallback: string): string {
  const cleaned = value?.trim().replace(/^['"]|['"]$/g, "").trim();
  return cleaned && cleaned.length > 0 ? cleaned : fallback;
}

export const STELLAR_CONFIG = {
  rpcUrl: envOr(
    process.env.NEXT_PUBLIC_RPC_URL,
    "https://soroban-testnet.stellar.org",
  ),
  horizonUrl: envOr(
    process.env.NEXT_PUBLIC_HORIZON_URL,
    "https://horizon-testnet.stellar.org",
  ),
  networkPassphrase: envOr(
    process.env.NEXT_PUBLIC_NETWORK_PASSPHRASE,
    "Test SDF Network ; September 2015",
  ),
  x402Network: "stellar:testnet" as const,
  /** Smart Account WASM hash — OpenZeppelin stellar-accounts v0.8.0. */
  accountWasmHash: envOr(
    process.env.NEXT_PUBLIC_ACCOUNT_WASM_HASH,
    "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1",
  ),
  /** Verifiers (1e513890 reused by v0.8.0 wallets per deployment doc). */
  webauthnVerifierAddress: envOr(
    process.env.NEXT_PUBLIC_WEBAUTHN_VERIFIER_ADDRESS,
    "CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F",
  ),
  ed25519VerifierAddress: envOr(
    process.env.NEXT_PUBLIC_ED25519_VERIFIER_ADDRESS,
    "CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4",
  ),
  /** Spending limit policy contract — stellar-accounts v0.8.0. */
  spendingLimitPolicyAddress: envOr(
    process.env.NEXT_PUBLIC_SPENDING_LIMIT_POLICY_ADDRESS,
    "CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5",
  ),
  /** Official Circle Testnet USDC contract (SAC). */
  usdcContractId: envOr(
    process.env.NEXT_PUBLIC_USDC_CONTRACT_ID,
    "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  ),
  usdcIssuer: envOr(
    process.env.NEXT_PUBLIC_USDC_ISSUER,
    "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  ),
} as const;

export type ServiceId = "weather" | "market-brief" | "premium-report";

export interface DemoServiceDefinition {
  id: ServiceId;
  name: string;
  description: string;
  path: string;
  defaultPriceUsdc: string;
  envPriceKey: string;
  sampleDataLabel: string;
}

export const DEMO_SERVICES: readonly DemoServiceDefinition[] = [
  {
    id: "weather",
    name: "Stellar Network Pulse",
    description:
      "Live Stellar Testnet ledger sequence, fee stats, and recent throughput from Horizon & Soroban RPC.",
    path: "/api/agent/services/weather",
    defaultPriceUsdc: "0.05",
    envPriceKey: "PRICE_WEATHER_USDC",
    sampleDataLabel: "Live Stellar Testnet data",
  },
  {
    id: "market-brief",
    name: "Live SDEX Brief",
    description:
      "Live Stellar Testnet SDEX XLM/USDC orderbook depth and spread snapshot from Horizon.",
    path: "/api/agent/services/market-brief",
    defaultPriceUsdc: "0.25",
    envPriceKey: "PRICE_MARKET_BRIEF_USDC",
    sampleDataLabel: "Live Stellar Testnet SDEX data",
  },
  {
    id: "premium-report",
    name: "Smart Wallet Security Audit",
    description:
      "Live on-chain Soroban security audit of your smart account's rules, spending cap, and USDC balance.",
    path: "/api/agent/services/premium-report",
    defaultPriceUsdc: "2.00",
    envPriceKey: "PRICE_PREMIUM_REPORT_USDC",
    sampleDataLabel: "Live on-chain Soroban audit",
  },
] as const;

export function getServiceById(id: string): DemoServiceDefinition | undefined {
  return DEMO_SERVICES.find((service) => service.id === id);
}

export function getServicePriceUsdc(service: DemoServiceDefinition): string {
  const fromEnv = process.env[service.envPriceKey]?.trim();
  if (fromEnv && /^\d+(\.\d{1,7})?$/.test(fromEnv)) {
    return fromEnv;
  }
  return service.defaultPriceUsdc;
}

export function explorerTxUrl(hash: string): string {
  return `${APP_CONFIG.explorerBaseUrl}/tx/${hash}`;
}

export function explorerContractUrl(address: string): string {
  return `${APP_CONFIG.explorerBaseUrl}/contract/${address}`;
}

export function explorerAccountUrl(address: string): string {
  return `${APP_CONFIG.explorerBaseUrl}/account/${address}`;
}
