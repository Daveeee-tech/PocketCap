"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  XCircle,
} from "lucide-react";
import { explorerTxUrl } from "@/lib/config";
import { formatUsdDisplay, parseUsdcToBaseUnits } from "@/lib/stellar/amounts";
import { truncateMiddle } from "@/lib/stellar/format";
import type { AgentAllowanceStatus } from "@/lib/wallet/types";

export type BuyServiceOutcomeKind = "approved" | "blocked" | "failed";

export interface BuyServiceToolOutput {
  status?: string;
  serviceId?: string;
  serviceName?: string;
  priceBaseUnits?: string;
  priceDisplay?: string;
  dailyLimitDisplay?: string;
  spentLast24hBaseUnits?: string;
  spentLast24hDisplay?: string;
  remainingDisplay?: string;
  errorCode?: number | null;
  errorTitle?: string;
  errorExplanation?: string;
  transactionHash?: string | null;
  message?: string;
  reason?: string;
}

/**
 * Classifies a real `tool-buy_service` output into Approved, Blocked, or Failed.
 * Never classifies a payment as Approved unless a real transactionHash is present.
 */
export function classifyBuyServiceOutcome(
  out: BuyServiceToolOutput | undefined,
): BuyServiceOutcomeKind {
  if (!out) return "failed";
  if (
    out.status === "paid" &&
    typeof out.transactionHash === "string" &&
    out.transactionHash.trim().length > 0
  ) {
    return "approved";
  }
  if (out.status === "blocked") {
    return "blocked";
  }
  return "failed";
}

function parseDisplayUsdToUnits(display?: string): bigint | null {
  if (!display) return null;
  const cleaned = display.replace(/[^0-9.]/g, "");
  if (!cleaned) return null;
  try {
    return parseUsdcToBaseUnits(cleaned);
  } catch {
    return null;
  }
}

interface TransactionResultCardProps {
  output: BuyServiceToolOutput;
  allowance: AgentAllowanceStatus | null;
  disabled?: boolean;
  onRequestLimitIncrease?: (input: {
    serviceId?: string;
    serviceName: string;
    priceDisplay: string;
  }) => void;
}

/**
 * Clean, data-driven transaction result card rendered in chat from real tool output.
 */
export function TransactionResultCard({
  output,
  allowance,
  disabled,
  onRequestLimitIncrease,
}: TransactionResultCardProps) {
  const [copiedHash, setCopiedHash] = useState(false);
  const [actionState, setActionState] = useState<"idle" | "requested" | "dismissed">("idle");

  const kind = classifyBuyServiceOutcome(output);
  const itemName = output.serviceName || "Data service";
  const priceDisplay = output.priceDisplay || "$0.00";

  if (kind === "approved") {
    const hash = String(output.transactionHash ?? "");
    const remainingText =
      output.remainingDisplay ||
      (allowance?.enabled
        ? formatUsdDisplay(BigInt(allowance.remainingBaseUnits))
        : null);

    const handleCopyHash = async () => {
      if (!hash) return;
      try {
        await navigator.clipboard.writeText(hash);
        setCopiedHash(true);
        setTimeout(() => setCopiedHash(false), 1500);
      } catch {
        // Ignore clipboard denial
      }
    };

    return (
      <div
        className="rounded-[14px] border bg-white p-4 shadow-[0_4px_14px_rgba(18,23,56,0.05)]"
        style={{ borderColor: "rgba(14, 122, 90, 0.28)" }}
      >
        {/* Header */}
        <div className="flex items-center gap-2 text-[#0e7a5a]">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="text-[14px] font-bold">Payment approved</span>
        </div>

        <p className="mt-1 text-[13px] text-[#565d7d]">
          Confirmed on Stellar Testnet and data delivered.
        </p>

        {/* Item name & price in large text */}
        <div className="mt-3 flex items-baseline justify-between gap-3 rounded-xl bg-[#f3f5fa] px-3.5 py-3">
          <div className="font-display min-w-0 truncate text-[17px] font-semibold text-[#121738]">
            {itemName}
          </div>
          <div className="font-display tabular-nums shrink-0 text-[22px] font-bold text-[#121738]">
            {priceDisplay}
          </div>
        </div>

        {/* Amount paid & Remaining allowance */}
        <div className="mt-3 grid grid-cols-2 gap-2 text-[12px]">
          <div className="rounded-lg border border-[#d8dceb] px-3 py-2">
            <div className="text-[#565d7d]">Amount paid</div>
            <div className="tabular-nums mt-0.5 text-[14px] font-semibold text-[#121738]">
              {priceDisplay} USDC
            </div>
          </div>
          <div className="rounded-lg border border-[#d8dceb] px-3 py-2">
            <div className="text-[#565d7d]">Remaining allowance</div>
            <div className="tabular-nums mt-0.5 text-[14px] font-semibold text-[#0e7a5a]">
              {remainingText ? `${remainingText} left` : "Updated"}
            </div>
          </div>
        </div>

        {/* Shortened hash with Copy + Explorer links */}
        {hash && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#d8dceb] pt-3 text-[12px]">
            <span className="tabular-nums font-mono text-[#565d7d]">
              {truncateMiddle(hash, 8, 6)}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyHash}
                aria-label="Copy transaction hash"
                className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[#d8dceb] bg-[#f3f5fa] px-2.5 font-medium text-[#121738] transition-colors hover:border-[#24367f]"
              >
                {copiedHash ? (
                  <Check className="h-3.5 w-3.5 text-[#0e7a5a]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedHash ? "Copied" : "Copy"}</span>
              </button>
              <a
                href={explorerTxUrl(hash)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[#d8dceb] bg-white px-2.5 font-medium text-[#24367f] transition-colors hover:border-[#24367f]"
              >
                <span>Explorer</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (kind === "blocked") {
    const isOverLimit =
      output.errorCode === 3221 ||
      /over.*limit|spending limit/i.test(
        `${output.errorTitle ?? ""} ${output.errorExplanation ?? ""}`,
      );

    const shortReason = isOverLimit
      ? "This would go over your daily limit."
      : output.errorExplanation || "Stopped by your smart wallet rules.";

    // Derive real spent vs daily limit values from tool output (with live allowance fallback)
    const limitUnits =
      parseDisplayUsdToUnits(output.dailyLimitDisplay) ??
      (allowance?.enabled ? BigInt(allowance.limitBaseUnits) : null);
    const spentUnits =
      output.spentLast24hBaseUnits !== undefined
        ? BigInt(output.spentLast24hBaseUnits)
        : parseDisplayUsdToUnits(output.spentLast24hDisplay) ??
          (allowance?.enabled ? BigInt(allowance.spentInWindowBaseUnits) : null);
    const remainingUnits =
      parseDisplayUsdToUnits(output.remainingDisplay) ??
      (limitUnits !== null && spentUnits !== null
        ? limitUnits > spentUnits
          ? limitUnits - spentUnits
          : 0n
        : null);

    const hasCapStats = limitUnits !== null && limitUnits > 0n && spentUnits !== null;
    const spentPct = hasCapStats
      ? Math.max(0, Math.min(100, Number((spentUnits * 100n) / limitUnits)))
      : 0;

    return (
      <div
        className="rounded-[14px] border bg-white p-4 shadow-[0_4px_14px_rgba(18,23,56,0.05)]"
        style={{ borderColor: "rgba(190, 52, 42, 0.32)" }}
      >
        {/* Header */}
        <div className="flex items-center gap-2 text-[#be342a]">
          <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="text-[14px] font-bold">Payment blocked</span>
        </div>

        <p className="mt-1 text-[13px] text-[#565d7d]">{shortReason}</p>

        {/* Item name & price in large text */}
        <div className="mt-3 flex items-baseline justify-between gap-3 rounded-xl bg-[#fceceb]/65 px-3.5 py-3">
          <div className="font-display min-w-0 truncate text-[17px] font-semibold text-[#121738]">
            {itemName}
          </div>
          <div className="font-display tabular-nums shrink-0 text-[22px] font-bold text-[#be342a]">
            {priceDisplay}
          </div>
        </div>

        {/* Spent vs Daily limit progress bar */}
        {hasCapStats && (
          <div className="mt-3 rounded-xl border border-[#d8dceb] bg-[#f3f5fa] p-3">
            <div className="tabular-nums flex items-baseline justify-between text-[12px]">
              <span className="font-medium text-[#565d7d]">Daily limit</span>
              <span className="font-semibold text-[#121738]">
                {formatUsdDisplay(spentUnits)} of {formatUsdDisplay(limitUnits)}
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={spentPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Daily spending limit used"
              className="mt-2 h-2 overflow-hidden rounded-full bg-[#d8dceb]"
            >
              <div
                className="h-full rounded-full bg-[#24367f] transition-[width] duration-300"
                style={{ width: `${spentPct}%` }}
              />
            </div>
            <div className="tabular-nums mt-1.5 text-[12px] font-medium text-[#565d7d]">
              {formatUsdDisplay(remainingUnits ?? 0n)} remaining
            </div>
          </div>
        )}

        {/* Request limit increase / Not now buttons */}
        {isOverLimit && onRequestLimitIncrease && (
          <div className="mt-3.5">
            {actionState === "requested" ? (
              <p className="text-[12px] font-medium text-[#24367f]">
                Limit increase requested — review and approve with your passkey below.
              </p>
            ) : actionState === "dismissed" ? (
              <p className="text-[12px] text-[#565d7d]">
                Skipped — your daily limit was not changed.
              </p>
            ) : (
              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    setActionState("requested");
                    onRequestLimitIncrease({
                      serviceId: output.serviceId,
                      serviceName: itemName,
                      priceDisplay,
                    });
                  }}
                  className="btn-glass btn-glass-gold flex-1 text-[13px]"
                >
                  Request limit increase
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => setActionState("dismissed")}
                  className="btn-glass btn-glass-secondary px-4 text-[13px]"
                >
                  Not now
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // Failed (network / system / allowlist rejection)
  return (
    <div
      className="rounded-[14px] border bg-white p-4 shadow-[0_4px_14px_rgba(18,23,56,0.05)]"
      style={{ borderColor: "rgba(217, 119, 6, 0.38)" }}
    >
      <div className="flex items-center gap-2 text-[#b45309]">
        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="text-[14px] font-bold">Something went wrong</span>
      </div>
      <p className="mt-1 text-[13px] text-[#565d7d]">
        {output.message ||
          output.reason ||
          output.errorExplanation ||
          "The payment could not be completed. Check your wallet activity before retrying."}
      </p>
      {output.serviceName && (
        <div className="mt-3 flex items-baseline justify-between gap-3 rounded-xl bg-[#fef3c7]/60 px-3.5 py-2.5">
          <div className="font-display min-w-0 truncate text-[16px] font-semibold text-[#121738]">
            {itemName}
          </div>
          {output.priceDisplay && (
            <div className="font-display tabular-nums shrink-0 text-[20px] font-bold text-[#121738]">
              {priceDisplay}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
