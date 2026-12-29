import { NextResponse } from "next/server";
import { getTransactionsStorageBackend } from "@/lib/db/transactions";

export const runtime = "nodejs";

const REQUIRED_SERVER_VARS = [
  "RELAY_SECRET_KEY",
  "FACILITATOR_SECRET_KEY",
  "TREASURY_SECRET_KEY",
  "MERCHANT_PUBLIC_KEY",
  "AGENT_MASTER_SECRET",
  "SESSION_SECRET",
] as const;

/**
 * Safe deployment diagnostic endpoint.
 * Reports ONLY whether required server env var names are present (NEVER returns values).
 */
export async function GET() {
  const missing = REQUIRED_SERVER_VARS.filter(
    (name) => !process.env[name]?.trim(),
  );
  const hasAiKey = Boolean(
    process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ||
      process.env.ANTHROPIC_API_KEY?.trim(),
  );
  return NextResponse.json({
    ok: missing.length === 0 && hasAiKey,
    missingServerEnvVars: missing,
    aiKeyConfigured: hasAiKey,
    transactionsStorage: getTransactionsStorageBackend(),
    appUrlConfigured: Boolean(process.env.NEXT_PUBLIC_APP_URL?.trim()),
  });
}
