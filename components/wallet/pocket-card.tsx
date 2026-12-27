"use client";

import { formatUsdDisplay } from "@/lib/stellar/amounts";
import type { AgentAllowanceStatus, PendingApproval } from "@/lib/wallet/types";

interface PocketCardProps {
  allowance: AgentAllowanceStatus | null;
  loading?: boolean;
  pendingApproval: PendingApproval | null;
  onChangeLimit: () => void;
  onRevoke: () => void;
}

export function PocketCard({
  allowance,
  loading,
  pendingApproval,
  onChangeLimit,
  onRevoke,
}: PocketCardProps) {
  const enabled = Boolean(allowance?.enabled && !allowance.expired);
  const limit = BigInt(allowance?.limitBaseUnits ?? "0");
  const spent = BigInt(allowance?.spentInWindowBaseUnits ?? "0");
  const remaining = BigInt(allowance?.remainingBaseUnits ?? "0");

  const fillPct =
    enabled && limit > 0n
      ? Math.max(0, Math.min(100, Number((remaining * 100n) / limit)))
      : 0;

  let expiryLabel = "No expiry set";
  if (allowance?.validUntilLedger && allowance.currentLedger) {
    const ledgersLeft = allowance.validUntilLedger - allowance.currentLedger;
    if (ledgersLeft <= 0) {
      expiryLabel = "Expired";
    } else {
      const daysLeft = Math.max(1, Math.round((ledgersLeft * 5) / 86_400));
      expiryLabel = `Expires in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`;
    }
  }

  const overflowShortfall =
    pendingApproval && BigInt(pendingApproval.priceBaseUnits) > remaining
      ? BigInt(pendingApproval.priceBaseUnits) - remaining
      : 0n;

  return (
    <div className="relative">
      {pendingApproval && overflowShortfall > 0n && (
        <div
          className="pocket-overflow-banner mx-6 -mb-3 px-3.5 pt-3 pb-5 text-center text-[13px] font-semibold"
          style={{ color: "var(--text)" }}
        >
          {pendingApproval.serviceName} (
          {formatUsdDisplay(BigInt(pendingApproval.priceBaseUnits))}) needs{" "}
          {formatUsdDisplay(overflowShortfall)} more above your daily cap
        </div>
      )}

      <div className="pocket-shell px-5 pt-5 pb-6">
        <div className="stitch-line relative z-10 mb-4 flex items-baseline justify-between pt-3.5">
          <span className="text-[13px] font-medium text-[#e6ebf8]">
            Daily limit (in the last 24 hours)
          </span>
          <span className="tabular-nums text-[15px] font-bold text-[#f5b32e]">
            {loading
              ? "..."
              : enabled
                ? formatUsdDisplay(limit)
                : "Not set"}
          </span>
        </div>

        {loading ? (
          <div className="relative z-10 space-y-3 py-2">
            <div className="h-8 w-36 animate-pulse rounded-lg bg-white/15" />
            <div className="h-4 w-48 animate-pulse rounded bg-white/10" />
            <div className="h-2.5 w-full rounded-full bg-white/15" />
          </div>
        ) : enabled ? (
          <>
            <div className="font-display tabular-nums relative z-10 text-[32px] leading-[1.1] font-semibold text-white">
              {formatUsdDisplay(remaining)} left
            </div>
            <div className="tabular-nums relative z-10 mt-1 mb-4 text-[13px] text-[#d7dff4]">
              {formatUsdDisplay(spent)} spent · {expiryLabel}
            </div>
            <div className="relative z-10 mb-4 h-2.5 overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-white/95 transition-[width] duration-300 ease-out"
                style={{ width: `${fillPct}%` }}
              />
            </div>
            <div className="relative z-10 flex gap-2.5">
              <button
                type="button"
                onClick={onChangeLimit}
                className="btn-glass flex-1 border-white/30 bg-white/15 text-[14px] text-white hover:border-white/50 hover:bg-white/25"
              >
                Change limit
              </button>
              <button
                type="button"
                onClick={onRevoke}
                className="btn-glass border-[#ff8a7a]/45 bg-[#be342a]/25 px-4 text-[14px] text-[#ffd0c9] hover:border-[#ff8a7a]/80 hover:bg-[#be342a]/45 hover:text-white"
              >
                Revoke
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="font-display relative z-10 text-[24px] leading-tight font-semibold text-white">
              {allowance?.expired ? "Agent key expired" : "No agent allowance yet"}
            </div>
            <p className="relative z-10 mt-1.5 mb-5 text-[13px] text-[#d7dff4]">
              Set a 24-hour USDC spending cap so your AI agent can buy data on Testnet without touching your owner key.
            </p>
            <button
              type="button"
              onClick={onChangeLimit}
              className="btn-glass btn-glass-gold relative z-10 w-full text-[14px]"
            >
              Set daily limit
            </button>
          </>
        )}
      </div>
    </div>
  );
}
