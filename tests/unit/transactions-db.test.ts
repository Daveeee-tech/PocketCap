import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  closeTransactionsDb,
  listTransactionsForWallet,
  saveTransactionRecord,
  type TransactionRecord,
} from "@/lib/db/transactions";
import { TransactionsList } from "@/components/wallet/transactions-list";

const tempDirs: string[] = [];

afterEach(() => {
  closeTransactionsDb();
  delete process.env.POCKETCAP_DB_PATH;
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("Persistent SQLite Transaction History", () => {
  it("persists approved, blocked, failed, and limit-increase decisions per wallet and isolates wallets", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pocketcap-tx-"));
    tempDirs.push(tmpDir);
    const dbFile = path.join(tmpDir, "test.db");
    process.env.POCKETCAP_DB_PATH = dbFile;

    const walletA = "CBFI7EC2H63IGCW7WGFR36D6D5WNKVEA7NLPUV2UXDKI7E74DFDMTK74";
    const walletB = "CA6FXC77777777777777777777777777777777777777777777777777";

    await saveTransactionRecord({
      id: "tx-approved-1",
      walletAddress: walletA,
      kind: "agent_payment",
      itemName: "Market brief",
      amountBaseUnits: "2500000",
      amountDisplay: "$0.25",
      status: "approved",
      createdAt: "2026-12-29T17:00:00.000Z",
      txHash: "bceff236a1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef01234cd7a",
    });

    await saveTransactionRecord({
      id: "tx-blocked-1",
      walletAddress: walletA,
      kind: "agent_payment",
      itemName: "Premium report",
      amountBaseUnits: "20000000",
      amountDisplay: "$2.00",
      status: "blocked",
      createdAt: "2026-12-29T17:01:00.000Z",
      reason: "This would go over your daily limit.",
      errorCode: 3221,
    });

    await saveTransactionRecord({
      id: "tx-failed-1",
      walletAddress: walletA,
      kind: "agent_payment",
      itemName: "Weather snapshot",
      amountBaseUnits: "500000",
      amountDisplay: "$0.05",
      status: "failed",
      createdAt: "2026-12-29T17:02:00.000Z",
      reason: "Network timeout contacting paid API.",
    });

    // Limit increase starts pending, then updates to owner-approved
    await saveTransactionRecord({
      id: "appr-1",
      walletAddress: walletA,
      kind: "limit_increase",
      itemName: "Limit increase (Premium report)",
      amountBaseUnits: "30000000",
      amountDisplay: "$3.00",
      status: "blocked",
      createdAt: "2026-12-29T17:03:00.000Z",
      reason: "Owner approval needed for Premium report",
      limitDecision: "pending",
      previousLimitDisplay: "$1.00",
      proposedLimitDisplay: "$3.00",
    });

    await saveTransactionRecord({
      id: "appr-1",
      walletAddress: walletA,
      kind: "limit_increase",
      itemName: "Limit increase (Premium report)",
      amountBaseUnits: "30000000",
      amountDisplay: "$3.00",
      status: "approved",
      createdAt: "2026-12-29T17:03:00.000Z",
      reason: "Approved by owner with passkey ($1.00 → $3.00).",
      txHash: "1111222233334444555566667777888899990000aaaabbbbccccddddeeeeffff",
      limitDecision: "approved",
      previousLimitDisplay: "$1.00",
      proposedLimitDisplay: "$3.00",
    });

    // Close and reopen the SQLite database file from disk (simulates a full server restart)
    closeTransactionsDb();
    expect(fs.existsSync(dbFile)).toBe(true);

    const listA = await listTransactionsForWallet(walletA);
    expect(listA).toHaveLength(4);
    // Newest first
    expect(listA[0]?.id).toBe("appr-1");
    expect(listA[0]?.status).toBe("approved");
    expect(listA[0]?.limitDecision).toBe("approved");
    expect(listA[1]?.id).toBe("tx-failed-1");
    expect(listA[2]?.id).toBe("tx-blocked-1");
    expect(listA[3]?.id).toBe("tx-approved-1");

    // Wallet B cannot see Wallet A's transactions
    const listB = await listTransactionsForWallet(walletB);
    expect(listB).toHaveLength(0);
  });

  it("renders TransactionsList with All/Approved/Blocked/Failed filters, reasons, hashes, and empty state", () => {
    const emptyHtml = renderToStaticMarkup(
      React.createElement(TransactionsList, {
        items: [],
        filter: "all",
        onFilterChange: () => {},
        sessionVerified: true,
        onVerifySession: () => {},
      }),
    );
    expect(emptyHtml).toContain("No transactions yet");
    expect(emptyHtml).toContain("All");
    expect(emptyHtml).toContain("Approved");
    expect(emptyHtml).toContain("Blocked");
    expect(emptyHtml).toContain("Failed");

    const sample: TransactionRecord[] = [
      {
        id: "r1",
        walletAddress: "CBFI7EC2H63IGCW7WGFR36D6D5WNKVEA7NLPUV2UXDKI7E74DFDMTK74",
        kind: "agent_payment",
        itemName: "Premium report",
        amountBaseUnits: "20000000",
        amountDisplay: "$2.00",
        status: "blocked",
        createdAt: "2026-12-29T17:01:00.000Z",
        reason: "This would go over your daily limit.",
      },
      {
        id: "r2",
        walletAddress: "CBFI7EC2H63IGCW7WGFR36D6D5WNKVEA7NLPUV2UXDKI7E74DFDMTK74",
        kind: "agent_payment",
        itemName: "Market brief",
        amountBaseUnits: "2500000",
        amountDisplay: "$0.25",
        status: "approved",
        createdAt: "2026-12-29T17:00:00.000Z",
        txHash: "bceff236a1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef01234cd7a",
      },
    ];

    const listHtml = renderToStaticMarkup(
      React.createElement(TransactionsList, {
        items: sample,
        filter: "all",
        onFilterChange: () => {},
        sessionVerified: true,
        onVerifySession: () => {},
      }),
    );
    expect(listHtml).toContain("Premium report");
    expect(listHtml).toContain("This would go over your daily limit.");
    expect(listHtml).toContain("Market brief");
    expect(listHtml).toContain("Copy");
    expect(listHtml).toContain("Explorer");
  });
});
