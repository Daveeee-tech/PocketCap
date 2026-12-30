"use client";

import { useState } from "react";
import { ShieldCheck, ShieldAlert, Loader2 } from "lucide-react";
import type { AgentAllowanceStatus } from "@/lib/wallet/types";
import type { GuardrailCheckResult } from "@/app/api/wallet/guardrails/route";

interface GuardrailsCardProps {
  allowance: AgentAllowanceStatus | null;
  sessionVerified: boolean;
  onVerifySession: () => void;
}

export function GuardrailsCard({
  allowance,
  sessionVerified,
  onVerifySession,
}: GuardrailsCardProps) {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<GuardrailCheckResult[] | null>(null);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);

  const agentActive = Boolean(allowance?.enabled && !allowance.expired);

  const handleRunTests = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await fetch("/api/wallet/guardrails", {
        method: "POST",
        cache: "no-store",
      });
      const data = (await res.json()) as {
        checks?: GuardrailCheckResult[];
        checkedAt?: string;
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.checks)) {
        setError(data.error ?? "Could not run guardrail simulations.");
        return;
      }
      setResults(data.checks);
      setCheckedAt(data.checkedAt ?? new Date().toISOString());
    } catch {
      setError("Network error while simulating attacks on Stellar Testnet.");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div
      className="rounded-[14px] border p-4"
      style={{ borderColor: "var(--border)", background: "var(--surface)" }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#24367f]" aria-hidden="true" />
          <h3 className="font-display text-[16px] font-semibold text-[#121738]">
            Security guardrails
          </h3>
        </div>

        {!sessionVerified ? (
          <button
            type="button"
            onClick={onVerifySession}
            className="btn-chip min-h-[44px] px-3.5 text-[12px] font-semibold"
          >
            Verify passkey
          </button>
        ) : (
          <button
            type="button"
            disabled={!agentActive || running}
            onClick={handleRunTests}
            className="btn-chip min-h-[44px] px-3.5 text-[12px] font-semibold"
          >
            {running ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Simulating...</span>
              </>
            ) : results ? (
              <span>Re-test guardrails</span>
            ) : (
              <span>Test guardrails live</span>
            )}
          </button>
        )}
      </div>

      <p className="mt-1.5 text-[12px] leading-snug text-[#565d7d]">
        {agentActive
          ? "Simulate 3 real attacks on Stellar Testnet with your agent key (over-limit spend, USDC approve drainer, and owner takeover). Spends $0."
          : "Set a daily limit above to run live on-chain Soroban attack simulations against your wallet."}
      </p>

      {error && (
        <div
          role="alert"
          className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#be342a]/30 bg-[#fceceb] px-3 py-2 text-[12px] text-[#be342a]"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={handleRunTests}
            disabled={running}
            className="btn-chip min-h-[44px] shrink-0 bg-white px-3 text-[12px] font-semibold text-[#be342a]"
          >
            Try again
          </button>
        </div>
      )}

      {results && (
        <div className="mt-3 space-y-2 border-t pt-3" style={{ borderColor: "var(--border)" }}>
          {results.map((check) => (
            <div
              key={check.id}
              className="rounded-xl border p-2.5 text-[12px]"
              style={{
                borderColor: check.blockedOnChain
                  ? "rgba(14, 122, 90, 0.25)"
                  : "rgba(190, 52, 42, 0.35)",
                background: check.blockedOnChain
                  ? "rgba(231, 245, 240, 0.55)"
                  : "var(--stop-bg)",
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="font-semibold text-[#121738]">{check.title}</span>
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                  style={{
                    background: check.blockedOnChain ? "var(--paid-bg)" : "var(--stop-bg)",
                    color: check.blockedOnChain ? "var(--paid)" : "var(--stop)",
                  }}
                >
                  {check.blockedOnChain ? (
                    <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                  )}
                  {check.statusLabel}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-snug text-[#565d7d]">
                {check.explanation}
              </p>
            </div>
          ))}
          {checkedAt && (
            <div className="text-[11px] text-[#565d7d]">
              Verified via live Stellar Testnet Soroban RPC simulation · $0 spent
            </div>
          )}
        </div>
      )}
    </div>
  );
}
