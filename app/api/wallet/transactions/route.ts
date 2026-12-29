import { NextResponse } from "next/server";
import { z } from "zod";
import { readSessionFromRequest } from "@/lib/wallet/session";
import {
  getTransactionsStorageBackend,
  listTransactionsForWallet,
  saveTransactionRecord,
} from "@/lib/db/transactions";

export const runtime = "nodejs";

const saveTxSchema = z.object({
  id: z.string().min(1).max(160),
  kind: z.enum(["agent_payment", "owner_send", "received", "limit_increase"]),
  itemName: z.string().min(1).max(160),
  amountBaseUnits: z.string().regex(/^\d+$/),
  amountDisplay: z.string().min(1).max(40),
  status: z.enum(["approved", "blocked", "failed"]),
  createdAt: z.string().optional(),
  reason: z.string().max(400).nullable().optional(),
  txHash: z.string().max(128).nullable().optional(),
  counterparty: z.string().max(128).nullable().optional(),
  errorCode: z.number().int().nullable().optional(),
  limitDecision: z.enum(["pending", "approved", "declined"]).nullable().optional(),
  previousLimitDisplay: z.string().max(40).nullable().optional(),
  proposedLimitDisplay: z.string().max(40).nullable().optional(),
});

/**
 * Owner-only persistent transaction history.
 * Strictly reads/writes ONLY for `session.walletAddress` from the verified httpOnly passkey cookie.
 */
export async function GET(request: Request) {
  const session = readSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { error: "Sign in with your passkey to view your transaction history." },
      { status: 401 },
    );
  }

  try {
    const items = await listTransactionsForWallet(session.walletAddress);
    return NextResponse.json({
      walletAddress: session.walletAddress,
      storageBackend: getTransactionsStorageBackend(),
      items,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not load saved transactions.",
      },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const session = readSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { error: "Sign in with your passkey to record a transaction." },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = saveTxSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid transaction payload." },
      { status: 400 },
    );
  }

  try {
    const saved = await saveTransactionRecord({
      ...parsed.data,
      walletAddress: session.walletAddress,
      createdAt: parsed.data.createdAt || new Date().toISOString(),
    });
    return NextResponse.json({ success: true, item: saved });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not save transaction.",
      },
      { status: 500 },
    );
  }
}
