/**
 * One-command setup & dev launcher: `pnpm demo`
 *
 * - Reads `.env.local` (creates from `.env.example` if missing)
 * - Generates any missing Testnet keys & server secrets WITHOUT printing secrets
 * - Funds relay, facilitator, treasury, and merchant with Friendbot XLM
 * - Adds Circle Testnet USDC trustlines to treasury and merchant
 * - Prints the public treasury address to fund from https://faucet.circle.com/
 * - Starts Next.js dev server (`pnpm dev`)
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import {
  Asset,
  BASE_FEE,
  Horizon,
  Keypair,
  Operation,
  TransactionBuilder,
} from "@stellar/stellar-sdk";

const ROOT = process.cwd();
const ENV_EXAMPLE_PATH = path.join(ROOT, ".env.example");
const ENV_LOCAL_PATH = path.join(ROOT, ".env.local");

const HORIZON_URL =
  process.env.NEXT_PUBLIC_HORIZON_URL ?? "https://horizon-testnet.stellar.org";
const NETWORK_PASSPHRASE =
  process.env.NEXT_PUBLIC_NETWORK_PASSPHRASE ??
  "Test SDF Network ; September 2015";
const USDC_ISSUER =
  process.env.NEXT_PUBLIC_USDC_ISSUER ??
  "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";

function parseEnvFile(content: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    map.set(line.slice(0, eq).trim(), line.slice(eq + 1).trim());
  }
  return map;
}

function setEnvValue(content: string, key: string, value: string): string {
  const regex = new RegExp(`^${key}=.*$`, "m");
  if (regex.test(content)) {
    return content.replace(regex, `${key}=${value}`);
  }
  return `${content.trimEnd()}\n${key}=${value}\n`;
}

async function ensureFriendbotFunded(publicKey: string, label: string): Promise<void> {
  const horizon = new Horizon.Server(HORIZON_URL);
  try {
    await horizon.loadAccount(publicKey);
    console.log(`  [ok] ${label} already funded (${publicKey})`);
    return;
  } catch {
    // Fund via Friendbot
  }
  const res = await fetch(
    `https://friendbot.stellar.org?addr=${encodeURIComponent(publicKey)}`,
  );
  if (!res.ok) {
    throw new Error(`Friendbot failed for ${label} (${publicKey}): HTTP ${res.status}`);
  }
  console.log(`  [funded] ${label} via Friendbot (${publicKey})`);
}

async function ensureUsdcTrustline(secretKey: string, label: string): Promise<{ hasUsdc: boolean; balance: string }> {
  const keypair = Keypair.fromSecret(secretKey);
  const horizon = new Horizon.Server(HORIZON_URL);
  const account = await horizon.loadAccount(keypair.publicKey());

  const existing = account.balances.find(
    (b) =>
      b.asset_type !== "native" &&
      "asset_code" in b &&
      b.asset_code === "USDC" &&
      "asset_issuer" in b &&
      b.asset_issuer === USDC_ISSUER,
  );
  if (existing && "balance" in existing) {
    const num = Number.parseFloat(existing.balance);
    console.log(`  [ok] ${label} USDC trustline active (balance: ${existing.balance} USDC)`);
    return { hasUsdc: num > 0, balance: existing.balance };
  }

  const usdc = new Asset("USDC", USDC_ISSUER);
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(Operation.changeTrust({ asset: usdc }))
    .setTimeout(30)
    .build();
  tx.sign(keypair);
  await horizon.submitTransaction(tx);
  console.log(`  [trustline] Added Testnet USDC trustline for ${label}`);
  return { hasUsdc: false, balance: "0.00" };
}

async function topUpTreasuryUsdcViaTestnetDex(secretKey: string, targetUsdc = "50.0000000"): Promise<string | null> {
  const keypair = Keypair.fromSecret(secretKey);
  const horizon = new Horizon.Server(HORIZON_URL);
  const account = await horizon.loadAccount(keypair.publicKey());
  const usdc = new Asset("USDC", USDC_ISSUER);

  try {
    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: NETWORK_PASSPHRASE,
    })
      .addOperation(
        Operation.pathPaymentStrictReceive({
          sendAsset: Asset.native(),
          sendMax: "500",
          destination: keypair.publicKey(),
          destAsset: usdc,
          destAmount: targetUsdc,
          path: [],
        }),
      )
      .setTimeout(30)
      .build();
    tx.sign(keypair);
    const res = await horizon.submitTransaction(tx);
    console.log(`  [funded] Swapped Testnet XLM -> ${targetUsdc} Circle Testnet USDC on SDEX (tx ${res.hash})`);
    return res.hash;
  } catch (err) {
    console.log(`  [info] Could not auto-swap Testnet USDC on SDEX (${err instanceof Error ? err.message : "unknown"}). Use https://faucet.circle.com/ instead.`);
    return null;
  }
}

async function main() {
  console.log("\nPocketCap Testnet Setup\n");

  if (!fs.existsSync(ENV_LOCAL_PATH)) {
    fs.copyFileSync(ENV_EXAMPLE_PATH, ENV_LOCAL_PATH);
    console.log("Created .env.local from .env.example");
  }

  let content = fs.readFileSync(ENV_LOCAL_PATH, "utf8");
  const env = parseEnvFile(content);

  const keyNames = [
    ["RELAY_SECRET_KEY", "Relay (fee sponsor)"],
    ["FACILITATOR_SECRET_KEY", "Facilitator (x402 settler)"],
    ["TREASURY_SECRET_KEY", "Treasury (test USDC faucet)"],
    ["MERCHANT_SECRET_KEY", "Merchant (demo API receiver)"],
  ] as const;

  const keypairs = new Map<string, Keypair>();

  for (const [envKey, label] of keyNames) {
    let secret = env.get(envKey) ?? "";
    if (!secret) {
      const kp = Keypair.random();
      secret = kp.secret();
      content = setEnvValue(content, envKey, secret);
      env.set(envKey, secret);
      console.log(`  [generated] ${label} keypair -> stored in .env.local`);
      keypairs.set(envKey, kp);
    } else {
      keypairs.set(envKey, Keypair.fromSecret(secret));
    }
  }

  const merchantPub = keypairs.get("MERCHANT_SECRET_KEY")!.publicKey();
  if (env.get("MERCHANT_PUBLIC_KEY") !== merchantPub) {
    content = setEnvValue(content, "MERCHANT_PUBLIC_KEY", merchantPub);
    env.set("MERCHANT_PUBLIC_KEY", merchantPub);
  }

  for (const secretName of ["AGENT_MASTER_SECRET", "SESSION_SECRET"] as const) {
    if (!env.get(secretName)) {
      const generated = crypto.randomBytes(32).toString("hex");
      content = setEnvValue(content, secretName, generated);
      env.set(secretName, generated);
      console.log(`  [generated] ${secretName} -> stored in .env.local`);
    }
  }

  fs.writeFileSync(ENV_LOCAL_PATH, content, "utf8");

  console.log("\nFunding separate Testnet accounts (XLM)...");
  for (const [envKey, label] of keyNames) {
    await ensureFriendbotFunded(keypairs.get(envKey)!.publicKey(), label);
  }

  console.log("\nChecking USDC trustlines...");
  let treasuryStatus = await ensureUsdcTrustline(
    env.get("TREASURY_SECRET_KEY")!,
    "Treasury",
  );
  await ensureUsdcTrustline(env.get("MERCHANT_SECRET_KEY")!, "Merchant");

  if (!treasuryStatus.hasUsdc) {
    const swapped = await topUpTreasuryUsdcViaTestnetDex(env.get("TREASURY_SECRET_KEY")!);
    if (swapped) {
      treasuryStatus = await ensureUsdcTrustline(env.get("TREASURY_SECRET_KEY")!, "Treasury");
    }
  }

  const treasuryPub = keypairs.get("TREASURY_SECRET_KEY")!.publicKey();
  console.log("\n--- Next step ---");
  if (!treasuryStatus.hasUsdc) {
    console.log("Fund your Treasury account with free Testnet USDC:");
    console.log("  1. Open https://faucet.circle.com/");
    console.log("  2. Choose Stellar Testnet");
    console.log(`  3. Paste address: ${treasuryPub}`);
  } else {
    console.log(`Treasury ready with ${treasuryStatus.balance} Testnet USDC.`);
  }
  if (!env.get("GOOGLE_GENERATIVE_AI_API_KEY") && !env.get("ANTHROPIC_API_KEY")) {
    console.log("Add GOOGLE_GENERATIVE_AI_API_KEY (or ANTHROPIC_API_KEY) in .env.local for the AI agent.");
  }

  const setupOnly = process.argv.includes("--setup-only");
  if (setupOnly) {
    console.log("\nSetup complete (--setup-only).\n");
    return;
  }

  console.log("\nStarting Next.js dev server...\n");
  const child = spawn("pnpm", ["dev"], {
    stdio: "inherit",
    shell: true,
    cwd: ROOT,
  });
  child.on("exit", (code) => process.exit(code ?? 0));
}

main().catch((err) => {
  console.error("Setup error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
