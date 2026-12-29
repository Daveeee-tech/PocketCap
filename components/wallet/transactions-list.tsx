"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  ShieldAlert,
  SlidersHorizontal,
} from "lucide-react";
import { explorerTxUrl } from "@/lib/config";
import { truncateMiddle } from "@/lib/stellar/format";
import type {
  TransactionRecord,
  TransactionStatus,
} from "@/lib/db/transactions";

export type TransactionsFilter = "all" | TransactionStatus;

function formatDateTime(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleString();
  }
}

interface TransactionsListProps {
  items: TransactionRecord[];
  filter: TransactionsFilter;
  onFilterChange: (next: TransactionsFilter) => void;
  loading?: boolean;
  sessionVerified: boolean;
  onVerifySession: () => void;
  title?: string;
}

const FILTER_OPTIONS: ReadonlyArray<{ key: TransactionsFilter; label: string }> =
  [
    { key: "all", label: "All" },
    { key: "approved", label: "Approved" },
    { key: "blocked", label: "Blocked" },
    { key: "failed", label: "Failed" },
  ];

export function TransactionsList({
  items,
  filter,
  onFilterChange,
  loading,
  sessionVerified,
  onVerifySession,
  title = "Transactions",
}: TransactionsListProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = items.filter((item) =>
    filter === "all" ? true : item.status === filter,
  );

  const handleCopyHash = async (id: string, hash: string) => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500);
    } catch {
      // Ignore clipboard denial
    }
  };

  return (
    <div>
      {/* Header + Filters */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
        <h2 className="font-display text-[18px] font-semibold text-[#121738]">
          {title}
        </h2>
        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label="Filter transactions"
        >
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                aria-pressed={active}
                onClick={() => onFilterChange(opt.key)}
                className={`btn-chip min-h-[36px] px-3 text-[13px] font-medium ${
                  active ? "btn-chip-active" : ""
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {!sessionVerified && (
        <div
          className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-[13px]"
          style={{ borderColor: "var(--border)", background: "var(--bg)" }}
        >
          <span style={{ color: "var(--text-muted)" }}>
            Verify your passkey to load your private saved transaction history.
          </span>
          <button
            type="button"
            onClick={onVerifySession}
            className="btn-chip min-h-[34px] px-3 text-[12px] font-semibold"
          >
            Verify with passkey
          </button>
        </div>
      )}

      {/* List */}
      <div className="border-t" style={{ borderColor: "var(--border)" }}>
        {loading && items.length === 0 ? (
          <div className="space-y-3 py-4">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-16 animate-pulse rounded-xl bg-black/[0.04]"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div
            className="py-10 text-center text-[14px]"
            style={{ color: "var(--text-muted)" }}
          >
            {items.length === 0 ? (
              <>
                No transactions yet. Claim test USDC or ask the agent to buy a
                service and every approved, blocked, failed, or limit-increase
                record will be saved here.
              </>
            ) : (
              <>No {filter} transactions yet.</>
            )}
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: "var(--border)" }}>
            {filtered.map((item) => {
              const isApproved = item.status === "approved";
              const isBlocked = item.status === "blocked";
              const isLimitReq = item.kind === "limit_increase";

              const statusBadge = isApproved
                ? {
                    bg: "var(--paid-bg)",
                    color: "var(--paid)",
                    label: "Approved",
                    Icon: CheckCircle2,
                  }
                : isBlocked
                  ? {
                      bg: "var(--stop-bg)",
                      color: "var(--stop)",
                      label: "Blocked",
                      Icon: ShieldAlert,
                    }
                  : {
                      bg: "#fef3c7",
                      color: "#b45309",
                      label: "Failed",
                      Icon: AlertTriangle,
                    };

              const StatusIcon = statusBadge.Icon;
              const amountPrefix =
                item.kind === "received"
                  ? "+"
                  : isLimitReq
                    ? "→ "
                    : isApproved
                      ? "-"
                      : "";

              return (
                <div key={item.id} className="py-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {isLimitReq && (
                          <SlidersHorizontal
                            className="h-3.5 w-3.5 shrink-0 text-[#24367f]"
                            aria-hidden="true"
                          />
                        )}
                        <span className="truncate text-[15px] font-semibold text-[#121738]">
                          {item.itemName}
                        </span>
                        <span
                          className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-semibold"
                          style={{
                            background: statusBadge.bg,
                            color: statusBadge.color,
                          }}
                        >
                          <StatusIcon className="h-3 w-3" aria-hidden="true" />
                          {statusBadge.label}
                        </span>
                        {isLimitReq && item.limitDecision && (
                          <span className="rounded-full border border-[#d8dceb] bg-[#f3f5fa] px-2 py-0.5 text-[11px] font-medium text-[#565d7d]">
                            {item.limitDecision === "approved"
                              ? "Owner approved"
                              : item.limitDecision === "declined"
                                ? "Owner declined"
                                : "Waiting for owner"}
                          </span>
                        )}
                      </div>

                      <div
                        className="mt-1 text-[12px]"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {formatDateTime(item.createdAt)}
                        {isLimitReq &&
                          item.previousLimitDisplay &&
                          item.proposedLimitDisplay && (
                            <>
                              {" "}
                              · Limit {item.previousLimitDisplay} →{" "}
                              {item.proposedLimitDisplay}
                            </>
                          )}
                      </div>
                    </div>

                    <div
                      className="tabular-nums shrink-0 text-right text-[15px] font-semibold"
                      style={{
                        color:
                          item.kind === "received"
                            ? "var(--paid)"
                            : isBlocked
                              ? "var(--stop)"
                              : item.status === "failed"
                                ? "#b45309"
                                : "var(--text)",
                      }}
                    >
                      {amountPrefix}
                      {item.amountDisplay}
                    </div>
                  </div>

                  {/* Reason (for blocked, failed, or limit increase requests) */}
                  {item.reason && (
                    <p
                      className="mt-2 rounded-lg px-3 py-2 text-[12px] leading-snug"
                      style={{
                        background: isBlocked
                          ? "rgba(190, 52, 42, 0.06)"
                          : item.status === "failed"
                            ? "rgba(217, 119, 6, 0.09)"
                            : "var(--bg)",
                        color: isBlocked
                          ? "var(--stop)"
                          : item.status === "failed"
                            ? "#92400e"
                            : "var(--text-muted)",
                      }}
                    >
                      {item.reason}
                    </p>
                  )}

                  {/* Transaction hash with Copy & Explorer links */}
                  {item.txHash && (
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                      <span className="tabular-nums font-mono text-[#565d7d]">
                        {truncateMiddle(item.txHash, 8, 6)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCopyHash(item.id, item.txHash!)}
                          aria-label="Copy transaction hash"
                          className="btn-chip min-h-[32px] px-2.5 text-[12px] font-medium"
                        >
                          {copiedId === item.id ? (
                            <Check className="h-3.5 w-3.5 text-[#0e7a5a]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>{copiedId === item.id ? "Copied" : "Copy"}</span>
                        </button>
                        <a
                          href={explorerTxUrl(item.txHash)}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-chip min-h-[32px] bg-white px-2.5 text-[12px] font-medium text-[#24367f]"
                        >
                          <span>Explorer</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
