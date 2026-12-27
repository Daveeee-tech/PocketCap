"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { ExternalLink, ShieldAlert, CheckCircle2 } from "lucide-react";
import { explorerTxUrl } from "@/lib/config";
import { formatUsdDisplay } from "@/lib/stellar/amounts";
import { truncateMiddle } from "@/lib/stellar/format";
import { saveAgentSpendingLimit } from "@/lib/wallet/client";
import type { ActivityItem, PendingApproval } from "@/lib/wallet/types";

interface AgentChatProps {
  walletAddress: string;
  sessionVerified: boolean;
  onVerifySession: () => void;
  onActivityEvent: (item: ActivityItem) => void;
  onRefreshWallet: () => void;
  onPendingApprovalChange: (approval: PendingApproval | null) => void;
}

const SUGGESTIONS = [
  { label: "Weather $0.05", prompt: "Buy the weather snapshot ($0.05)." },
  { label: "Market brief $0.25", prompt: "Buy the market brief ($0.25)." },
  { label: "Premium report $2.00", prompt: "Buy the premium report ($2.00)." },
] as const;

export function AgentChat({
  walletAddress,
  sessionVerified,
  onVerifySession,
  onActivityEvent,
  onRefreshWallet,
  onPendingApprovalChange,
}: AgentChatProps) {
  const [input, setInput] = useState("");
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [resolvedApprovals, setResolvedApprovals] = useState<
    Record<string, "approved" | "declined">
  >({});
  const [approvalError, setApprovalError] = useState<string | null>(null);
  const recordedToolCalls = useRef<Set<string>>(new Set());

  const transport = useMemo(
    () => new DefaultChatTransport({ api: "/api/agent" }),
    [],
  );

  const { messages, sendMessage, status, error } = useChat({ transport });
  const isStreaming = status === "submitted" || status === "streaming";

  // Observe completed tool parts to sync activity log, refresh balance, and surface pending approvals
  useEffect(() => {
    let latestPending: PendingApproval | null = null;

    for (const msg of messages) {
      for (const part of msg.parts) {
        if (!part.type.startsWith("tool-")) continue;
        const toolPart = part as unknown as {
          type: string;
          toolCallId?: string;
          state?: string;
          output?: Record<string, unknown>;
        };
        if (toolPart.state !== "output-available" || !toolPart.output) continue;
        const callId = toolPart.toolCallId ?? `${msg.id}-${toolPart.type}`;

        if (toolPart.type === "tool-buy_service") {
          const out = toolPart.output;
          if (!recordedToolCalls.current.has(callId)) {
            recordedToolCalls.current.add(callId);
            if (out.status === "paid" && typeof out.transactionHash === "string") {
              onActivityEvent({
                id: callId,
                timestamp: new Date().toISOString(),
                actor: "agent",
                status: "paid",
                title: String(out.serviceName ?? "Data service"),
                counterparty: "x402 merchant",
                amountBaseUnits: String(out.priceBaseUnits ?? "0"),
                txHash: out.transactionHash,
              });
              onRefreshWallet();
            } else if (out.status === "blocked") {
              onActivityEvent({
                id: callId,
                timestamp: new Date().toISOString(),
                actor: "agent",
                status: "blocked",
                title: String(out.serviceName ?? "Data service"),
                counterparty: "x402 merchant",
                amountBaseUnits: String(out.priceBaseUnits ?? "0"),
                errorCode:
                  typeof out.errorCode === "number" ? out.errorCode : null,
                errorMessage: String(out.errorExplanation ?? "Blocked by wallet"),
              });
            }
          }
        }

        if (
          toolPart.type === "tool-request_limit_increase" &&
          toolPart.output.status === "approval_required" &&
          toolPart.output.approval
        ) {
          const appr = toolPart.output.approval as PendingApproval;
          if (!resolvedApprovals[appr.id]) {
            latestPending = appr;
          }
        }
      }
    }

    onPendingApprovalChange(latestPending);
  }, [messages, resolvedApprovals, onActivityEvent, onRefreshWallet, onPendingApprovalChange]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isStreaming || !sessionVerified) return;
    setInput("");
    void sendMessage({ text: trimmed });
  };

  const handleApprove = async (approval: PendingApproval) => {
    setApprovingId(approval.id);
    setApprovalError(null);
    try {
      const res = await saveAgentSpendingLimit({
        walletAddress,
        limitBaseUnits: BigInt(approval.proposedLimitBaseUnits),
        existingRuleId: approval.ruleId,
        useSevenDayExpiry: false,
        currentLedger: 0,
      });
      if (!res.ok) {
        setApprovalError(res.error);
        return;
      }
      setResolvedApprovals((prev) => ({ ...prev, [approval.id]: "approved" }));
      onPendingApprovalChange(null);
      onRefreshWallet();
      const newLimitDisp = formatUsdDisplay(BigInt(approval.proposedLimitBaseUnits));
      void sendMessage({
        text: `Limit raised to ${newLimitDisp} (tx ${res.hash}). Please retry buying ${approval.serviceName} (${approval.serviceId}).`,
      });
    } finally {
      setApprovingId(null);
    }
  };

  const handleDecline = (approval: PendingApproval) => {
    setResolvedApprovals((prev) => ({ ...prev, [approval.id]: "declined" }));
    onPendingApprovalChange(null);
  };

  return (
    <div
      className="flex flex-col gap-3.5 rounded-[14px] border p-5"
      style={{ borderColor: "var(--border)", background: "var(--surface)" }}
    >
      <div className="flex items-center justify-between">
        <h2 className="font-display text-[18px] font-semibold">Agent</h2>
        <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
          x402 Testnet
        </span>
      </div>

      {!sessionVerified && (
        <div
          className="rounded-xl border p-3.5 text-[13px]"
          style={{ borderColor: "var(--border)", background: "var(--bg)" }}
        >
          <p className="mb-2.5" style={{ color: "var(--text-muted)" }}>
            Verify your passkey once to unlock the agent chat for this wallet.
          </p>
          <button
            type="button"
            onClick={onVerifySession}
            className="btn-glass btn-glass-primary w-full text-[14px]"
          >
            Verify with passkey
          </button>
        </div>
      )}

      {/* Messages */}
      <div className="flex max-h-[380px] flex-col gap-3 overflow-y-auto pr-0.5">
        {messages.length === 0 && (
          <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
            Ask the agent to check your allowance or buy sample data on Stellar
            Testnet. Payments over your daily cap are rejected on-chain by your
            smart account.
          </p>
        )}

        {messages.map((msg: UIMessage) => (
          <div key={msg.id} className="flex flex-col gap-2">
            {msg.parts.map((part, idx) => {
              if (part.type === "text" && part.text.trim()) {
                const isUser = msg.role === "user";
                return (
                  <div
                    key={idx}
                    className={`rounded-xl px-3.5 py-2.5 text-[14px] whitespace-pre-wrap ${
                      isUser
                        ? "max-w-[88%] self-end bg-[#24367f] text-white"
                        : ""
                    }`}
                    style={!isUser ? { background: "var(--bg)" } : undefined}
                  >
                    {part.text}
                  </div>
                );
              }

              if (part.type === "tool-buy_service") {
                const tp = part as unknown as {
                  state?: string;
                  output?: Record<string, unknown>;
                };
                if (tp.state !== "output-available") {
                  return (
                    <div
                      key={idx}
                      className="rounded-xl border px-3.5 py-2.5 text-[13px]"
                      style={{ borderColor: "var(--border)", color: "var(--text-muted)" }}
                    >
                      Requesting x402 quote &amp; signing with agent key...
                    </div>
                  );
                }
                const out = tp.output ?? {};
                if (out.status === "paid") {
                  const hash = String(out.transactionHash ?? "");
                  return (
                    <div
                      key={idx}
                      className="rounded-xl border p-3.5 text-[13px]"
                      style={{ borderColor: "var(--border)" }}
                    >
                      <div className="mb-1 flex items-center justify-between font-semibold">
                        <span className="inline-flex items-center gap-1.5">
                          <CheckCircle2 className="h-4 w-4 text-[#0e7a5a]" />
                          {String(out.serviceName ?? "Purchase")}
                        </span>
                        <span className="tabular-nums">
                          {String(out.priceDisplay ?? "")}
                        </span>
                      </div>
                      <div className="text-[12px] font-medium" style={{ color: "var(--paid)" }}>
                        Price received · Signed · Settled · Data delivered
                      </div>
                      {hash && (
                        <a
                          href={explorerTxUrl(hash)}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1.5 inline-flex items-center gap-1 text-[12px] underline"
                          style={{ color: "var(--link)" }}
                        >
                          {truncateMiddle(hash)}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  );
                }
                return (
                  <div
                    key={idx}
                    className="rounded-xl border p-3.5 text-[13px]"
                    style={{
                      borderColor: "rgba(190, 52, 42, 0.35)",
                      background: "var(--stop-bg)",
                      color: "var(--stop)",
                    }}
                  >
                    <div className="mb-1 flex items-center justify-between font-semibold">
                      <span className="inline-flex items-center gap-1.5">
                        <ShieldAlert className="h-4 w-4" />
                        {String(out.errorTitle ?? "Blocked")}
                      </span>
                      <span className="tabular-nums">{String(out.priceDisplay ?? "")}</span>
                    </div>
                    <p className="text-[12px]">
                      {String(out.errorExplanation ?? "Payment blocked by smart account.")}
                    </p>
                  </div>
                );
              }

              if (part.type === "tool-request_limit_increase") {
                const tp = part as unknown as {
                  state?: string;
                  output?: { status?: string; approval?: PendingApproval };
                };
                if (
                  tp.state !== "output-available" ||
                  tp.output?.status !== "approval_required" ||
                  !tp.output.approval
                ) {
                  return null;
                }
                const appr = tp.output.approval;
                const decision = resolvedApprovals[appr.id];
                return (
                  <div
                    key={idx}
                    className="rounded-[14px] border-2 border-[#f5b32e] p-4"
                    style={{ background: "var(--surface)" }}
                  >
                    <div className="text-[15px] font-bold">Limit increase requested</div>
                    <p className="mt-1 mb-3 text-[13px]" style={{ color: "var(--text-muted)" }}>
                      {appr.reason}
                    </p>
                    <div
                      className="tabular-nums mb-3 grid grid-cols-3 gap-2 rounded-lg p-2.5 text-[13px]"
                      style={{ background: "var(--bg)" }}
                    >
                      <div>
                        <div className="text-[12px]" style={{ color: "var(--text-muted)" }}>
                          Current
                        </div>
                        <strong>{formatUsdDisplay(BigInt(appr.currentLimitBaseUnits))}</strong>
                      </div>
                      <div>
                        <div className="text-[12px]" style={{ color: "var(--text-muted)" }}>
                          Spent (24h)
                        </div>
                        <strong>{formatUsdDisplay(BigInt(appr.spentInWindowBaseUnits))}</strong>
                      </div>
                      <div>
                        <div className="text-[12px]" style={{ color: "var(--text-muted)" }}>
                          New limit
                        </div>
                        <strong>{formatUsdDisplay(BigInt(appr.proposedLimitBaseUnits))}</strong>
                      </div>
                    </div>

                    {approvalError && (
                      <p className="mb-2 text-[12px]" style={{ color: "var(--stop)" }}>
                        {approvalError}
                      </p>
                    )}

                    {decision === "approved" ? (
                      <div className="text-[13px] font-semibold" style={{ color: "var(--paid)" }}>
                        Limit raised to{" "}
                        {formatUsdDisplay(BigInt(appr.proposedLimitBaseUnits))}
                      </div>
                    ) : decision === "declined" ? (
                      <div className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                        Declined — daily limit unchanged.
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={approvingId === appr.id}
                          onClick={() => handleApprove(appr)}
                          className="btn-glass btn-glass-gold flex-1 text-[14px]"
                        >
                          {approvingId === appr.id
                            ? "Signing..."
                            : "Approve with passkey"}
                        </button>
                        <button
                          type="button"
                          disabled={approvingId === appr.id}
                          onClick={() => handleDecline(appr)}
                          className="btn-glass btn-glass-secondary px-4 text-[14px]"
                        >
                          Decline
                        </button>
                      </div>
                    )}
                  </div>
                );
              }

              return null;
            })}
          </div>
        ))}
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl px-3 py-2 text-[13px]"
          style={{ background: "var(--stop-bg)", color: "var(--stop)" }}
        >
          {error.message || "Chat request failed."}
        </p>
      )}

      {/* Suggested task chips */}
      <div className="flex flex-wrap gap-1.5">
        {SUGGESTIONS.map((s) => (
          <button
            key={s.label}
            type="button"
            disabled={!sessionVerified || isStreaming}
            onClick={() => setInput(s.prompt)}
            className="min-h-[36px] rounded-full border px-3 text-[13px] transition-colors hover:border-[#24367f]"
            style={{
              borderColor: "var(--border)",
              background: "var(--bg)",
              color: "var(--text)",
            }}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* Composer */}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={!sessionVerified || isStreaming}
          placeholder="Ask the agent to buy data..."
          aria-label="Message the agent"
          className="min-h-[44px] flex-1 rounded-full border px-4 text-[14px]"
          style={{ borderColor: "var(--border)", background: "var(--bg)" }}
        />
        <button
          type="submit"
          disabled={!sessionVerified || isStreaming || !input.trim()}
          className="btn-glass btn-glass-primary px-5 text-[14px]"
        >
          {isStreaming ? "..." : "Send"}
        </button>
      </form>
    </div>
  );
}
