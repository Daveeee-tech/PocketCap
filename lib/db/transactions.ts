import fs from "node:fs";
import path from "node:path";

export type TransactionStatus = "approved" | "blocked" | "failed";
export type TransactionKind =
  | "agent_payment"
  | "owner_send"
  | "received"
  | "limit_increase";
export type LimitDecision = "pending" | "approved" | "declined";

export interface TransactionRecord {
  id: string;
  walletAddress: string;
  kind: TransactionKind;
  itemName: string;
  amountBaseUnits: string;
  amountDisplay: string;
  status: TransactionStatus;
  createdAt: string;
  reason?: string | null;
  txHash?: string | null;
  counterparty?: string | null;
  errorCode?: number | null;
  limitDecision?: LimitDecision | null;
  previousLimitDisplay?: string | null;
  proposedLimitDisplay?: string | null;
}

interface SqliteStatement {
  run: (...params: unknown[]) => unknown;
  all: (...params: unknown[]) => Array<Record<string, unknown>>;
}

interface SqliteDatabase {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStatement;
  close?: () => void;
}

type NodeSqliteModule = {
  DatabaseSync: new (path: string) => SqliteDatabase;
};

let sqliteDb: SqliteDatabase | null = null;
let sqlitePathUsed: string | null = null;

function getUpstashConfig(): { url: string; token: string } | null {
  const url = (
    process.env.UPSTASH_REDIS_REST_URL ??
    process.env.KV_REST_API_URL ??
    ""
  )
    .trim()
    .replace(/\/$/, "");
  const token = (
    process.env.UPSTASH_REDIS_REST_TOKEN ??
    process.env.KV_REST_API_TOKEN ??
    ""
  ).trim();
  if (url && token) {
    return { url, token };
  }
  return null;
}

export function getTransactionsStorageBackend():
  | "upstash"
  | "sqlite"
  | "sqlite-ephemeral" {
  if (getUpstashConfig()) return "upstash";
  return process.env.VERCEL === "1" ? "sqlite-ephemeral" : "sqlite";
}

export function closeTransactionsDb(): void {
  if (sqliteDb) {
    try {
      sqliteDb.close?.();
    } catch {
      // ignore close errors
    }
    sqliteDb = null;
    sqlitePathUsed = null;
  }
}

function getSqliteDb(): SqliteDatabase {
  const defaultLocalPath =
    process.env.VERCEL === "1"
      ? "/tmp/pocketcap.db"
      : path.join(process.cwd(), "data", "pocketcap.db");
  const configuredPath = process.env.POCKETCAP_DB_PATH?.trim() || defaultLocalPath;

  if (process.env.VERCEL === "1" && !process.env.POCKETCAP_DB_PATH) {
    console.warn(
      "[transactions-db] Upstash Redis env vars are not set on Vercel; falling back to ephemeral /tmp/pocketcap.db.",
    );
  }

  if (sqliteDb && sqlitePathUsed === configuredPath) {
    return sqliteDb;
  }

  if (configuredPath !== ":memory:") {
    fs.mkdirSync(path.dirname(configuredPath), { recursive: true });
  }

  const getBuiltin = (
    process as unknown as {
      getBuiltinModule?: (id: string) => NodeSqliteModule | undefined;
    }
  ).getBuiltinModule;
  const sqliteMod = getBuiltin?.("node:sqlite");
  if (!sqliteMod?.DatabaseSync) {
    throw new Error(
      "Node.js built-in sqlite module is unavailable. Ensure Node.js 22.12+ is running or configure UPSTASH_REDIS_REST_URL.",
    );
  }

  const db = new sqliteMod.DatabaseSync(configuredPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      wallet_address TEXT NOT NULL,
      kind TEXT NOT NULL,
      item_name TEXT NOT NULL,
      amount_base_units TEXT NOT NULL,
      amount_display TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      reason TEXT,
      tx_hash TEXT,
      counterparty TEXT,
      error_code INTEGER,
      limit_decision TEXT,
      previous_limit_display TEXT,
      proposed_limit_display TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_tx_wallet_created
      ON transactions (wallet_address, created_at DESC);
  `);

  sqliteDb = db;
  sqlitePathUsed = configuredPath;
  return db;
}

async function upstashCommand(
  cfg: { url: string; token: string },
  command: unknown[],
): Promise<unknown> {
  const res = await fetch(cfg.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Upstash Redis error (${res.status}): ${body.slice(0, 160)}`);
  }
  const data = (await res.json()) as { result?: unknown; error?: string };
  if (data.error) {
    throw new Error(`Upstash Redis error: ${data.error}`);
  }
  return data.result;
}

/**
 * Inserts or updates a transaction record permanently linked to `record.walletAddress`.
 */
export async function saveTransactionRecord(
  record: TransactionRecord,
): Promise<TransactionRecord> {
  const normalized: TransactionRecord = {
    ...record,
    createdAt: record.createdAt || new Date().toISOString(),
    reason: record.reason ?? null,
    txHash: record.txHash ?? null,
    counterparty: record.counterparty ?? null,
    errorCode: record.errorCode ?? null,
    limitDecision: record.limitDecision ?? null,
    previousLimitDisplay: record.previousLimitDisplay ?? null,
    proposedLimitDisplay: record.proposedLimitDisplay ?? null,
  };

  const upstash = getUpstashConfig();
  if (upstash) {
    const key = `pocketcap:txs:${normalized.walletAddress}`;
    await upstashCommand(upstash, [
      "HSET",
      key,
      normalized.id,
      JSON.stringify(normalized),
    ]);
    return normalized;
  }

  const db = getSqliteDb();
  db.prepare(`
    INSERT INTO transactions (
      id,
      wallet_address,
      kind,
      item_name,
      amount_base_units,
      amount_display,
      status,
      created_at,
      reason,
      tx_hash,
      counterparty,
      error_code,
      limit_decision,
      previous_limit_display,
      proposed_limit_display
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      kind = excluded.kind,
      item_name = excluded.item_name,
      amount_base_units = excluded.amount_base_units,
      amount_display = excluded.amount_display,
      status = excluded.status,
      reason = COALESCE(excluded.reason, transactions.reason),
      tx_hash = COALESCE(excluded.tx_hash, transactions.tx_hash),
      counterparty = COALESCE(excluded.counterparty, transactions.counterparty),
      error_code = COALESCE(excluded.error_code, transactions.error_code),
      limit_decision = COALESCE(excluded.limit_decision, transactions.limit_decision),
      previous_limit_display = COALESCE(excluded.previous_limit_display, transactions.previous_limit_display),
      proposed_limit_display = COALESCE(excluded.proposed_limit_display, transactions.proposed_limit_display)
    WHERE transactions.wallet_address = excluded.wallet_address
  `).run(
    normalized.id,
    normalized.walletAddress,
    normalized.kind,
    normalized.itemName,
    normalized.amountBaseUnits,
    normalized.amountDisplay,
    normalized.status,
    normalized.createdAt,
    normalized.reason,
    normalized.txHash,
    normalized.counterparty,
    normalized.errorCode,
    normalized.limitDecision,
    normalized.previousLimitDisplay,
    normalized.proposedLimitDisplay,
  );

  return normalized;
}

/**
 * Lists all saved transactions for a single wallet address, newest first.
 */
export async function listTransactionsForWallet(
  walletAddress: string,
  limit = 200,
): Promise<TransactionRecord[]> {
  const upstash = getUpstashConfig();
  if (upstash) {
    const key = `pocketcap:txs:${walletAddress}`;
    const raw = await upstashCommand(upstash, ["HVALS", key]);
    const list = Array.isArray(raw) ? raw : [];
    const parsed: TransactionRecord[] = [];
    for (const item of list) {
      if (typeof item !== "string") continue;
      try {
        const rec = JSON.parse(item) as TransactionRecord;
        if (rec && rec.walletAddress === walletAddress) {
          parsed.push(rec);
        }
      } catch {
        // skip malformed entry
      }
    }
    parsed.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return parsed.slice(0, limit);
  }

  const db = getSqliteDb();
  const rows = db
    .prepare(
      `
      SELECT
        id,
        wallet_address,
        kind,
        item_name,
        amount_base_units,
        amount_display,
        status,
        created_at,
        reason,
        tx_hash,
        counterparty,
        error_code,
        limit_decision,
        previous_limit_display,
        proposed_limit_display
      FROM transactions
      WHERE wallet_address = ?
      ORDER BY created_at DESC
      LIMIT ?
    `,
    )
    .all(walletAddress, limit);

  return rows.map((row) => ({
    id: String(row.id),
    walletAddress: String(row.wallet_address),
    kind: String(row.kind) as TransactionKind,
    itemName: String(row.item_name),
    amountBaseUnits: String(row.amount_base_units),
    amountDisplay: String(row.amount_display),
    status: String(row.status) as TransactionStatus,
    createdAt: String(row.created_at),
    reason: typeof row.reason === "string" ? row.reason : null,
    txHash: typeof row.tx_hash === "string" ? row.tx_hash : null,
    counterparty: typeof row.counterparty === "string" ? row.counterparty : null,
    errorCode: typeof row.error_code === "number" ? row.error_code : null,
    limitDecision:
      typeof row.limit_decision === "string"
        ? (row.limit_decision as LimitDecision)
        : null,
    previousLimitDisplay:
      typeof row.previous_limit_display === "string"
        ? row.previous_limit_display
        : null,
    proposedLimitDisplay:
      typeof row.proposed_limit_display === "string"
        ? row.proposed_limit_display
        : null,
  }));
}
