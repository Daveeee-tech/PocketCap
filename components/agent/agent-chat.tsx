"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { Loader2 } from "lucide-react";
import { formatUsdDisplay } from "@/lib/stellar/amounts";
import { saveAgentSpendingLimit } from "@/lib/wallet/client";
import type {
  ActivityItem,
  AgentAllowanceStatus,
  PendingApproval,
} from "@/lib/wallet/types";
import { ChatMarkdown } from "@/components/agent/chat-markdown";
import {
  TransactionOverlay,
  type TransactionOverlayState,
} from "@/components/agent/transaction-overlay";
import {
  TransactionResultCard,
  classifyBuyServiceOutcome,
  type BuyServiceToolOutput,
} from "@/components/agent/transaction-result-card";

const RESULT_FLASH_MS = 1500;
const PAYMENT_TIMEOUT_MS = 35_000;

interface AgentChatProps {
  walletAddress: string;
  allowance: AgentAllowanceStatus | null;
  sessionVerified: boolean;
  onVerifySession: () => void;
  onActivityEvent: (item: ActivityItem) => void;
  onRefreshWallet: () => void;
  onPendingApprovalChange: (approval: PendingApproval | null) => void;
}

const SUGGESTIONS = [
  {
    label: "Stellar Pulse $0.05",
    prompt: "Buy the Stellar Network Pulse ($0.05).",
  },
  {
    label: "SDEX Brief $0.25",
    prompt: "Buy the Live SDEX Brief ($0.25).",
  },
  {
    label: "Wallet Audit $2.00",
    prompt: "Buy the Smart Wallet Security Audit ($2.00).",
  },
] as const;

export function AgentChat({
  walletAddress,
  allowance,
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
  const [overlay, setOverlay] = useState<TransactionOverlayState>({
    phase: "idle",
  });
  const recordedToolCalls = useRef<Set<string>>(new Set());
  const flashedToolCalls = useRef<Set<string>>(new Set());
  const activePaymentCallIdRef = useRef<string | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timeoutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onRefreshWalletRef = useRef(onRefreshWallet);
  onRefreshWalletRef.current = onRefreshWallet;

  const transport = useMemo(
    () => new DefaultChatTransport({ api: "/api/agent" }),
    [],
  );

  const { messages, sendMessage, status, error } = useChat({ transport });
  const isStreaming = status === "submitted" || status === "streaming";
  const isLocked = isStreaming || overlay.phase !== "idle";

  const clearOverlayTimers = () => {
    if (flashTimerRef.current) {
      clearTimeout(flashTimerRef.current);
      flashTimerRef.current = null;
    }
    if (timeoutTimerRef.current) {
      clearTimeout(timeoutTimerRef.current);
      timeoutTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearOverlayTimers();
    };
  }, []);

  // Keep the latest result card or passkey approval card scrolled into view smoothly
  useEffect(() => {
    const el = messagesContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, isStreaming]);

  // Drive full-screen loading overlay + 1.5s result flash from real tool-buy_service lifecycle
  useEffect(() => {
    let inFlightCallId: string | null = null;
    let newlyCompleted: { callId: string; output: BuyServiceToolOutput } | null =
      null;

    for (const msg of messages) {
      for (const part of msg.parts) {
        if (part.type !== "tool-buy_service") continue;
        const tp = part as unknown as {
          toolCallId?: string;
          state?: string;
          output?: BuyServiceToolOutput;
        };
        const callId = tp.toolCallId ?? `${msg.id}-buy_service`;
        if (tp.state === "output-available") {
          if (!flashedToolCalls.current.has(callId)) {
            newlyCompleted = { callId, output: tp.output ?? {} };
          }
        } else if (!flashedToolCalls.current.has(callId)) {
          inFlightCallId = callId;
        }
      }
    }

    if (newlyCompleted) {
      flashedToolCalls.current.add(newlyCompleted.callId);
      activePaymentCallIdRef.current = null;
      clearOverlayTimers();
      const outcome = classifyBuyServiceOutcome(newlyCompleted.output);
      onRefreshWalletRef.current();
      const priceText = newlyCompleted.output.priceDisplay
        ? `${newlyCompleted.output.serviceName ?? "Payment"} · ${newlyCompleted.output.priceDisplay}`
        : undefined;
      setOverlay({
        phase: outcome,
        sublabel:
          outcome === "approved"
            ? priceText
              ? `${priceText} confirmed on Stellar Testnet.`
              : undefined
            : outcome === "blocked"
              ? newlyCompleted.output.errorCode === 3221
                ? "This would go over your daily limit."
                : newlyCompleted.output.errorExplanation
              : newlyCompleted.output.message ||
                newlyCompleted.output.reason ||
                "The payment could not be completed.",
      });
      flashTimerRef.current = setTimeout(() => {
        setOverlay({ phase: "idle" });
      }, RESULT_FLASH_MS);
      return;
    }

    // Only start/keep the loading spinner while the request is actually streaming.
    if (
      isStreaming &&
      inFlightCallId &&
      activePaymentCallIdRef.current !== inFlightCallId
    ) {
      activePaymentCallIdRef.current = inFlightCallId;
      clearOverlayTimers();
      setOverlay({
        phase: "loading",
        label: "Processing payment...",
      });
      timeoutTimerRef.current = setTimeout(() => {
        setOverlay({
          phase: "unknown",
          sublabel:
            "This is taking longer than expected. Check your Transactions tab before retrying.",
        });
      }, PAYMENT_TIMEOUT_MS);
      return;
    }

    // If streaming ended while a payment tool call never delivered output (e.g. AI provider 503),
    // mark that call handled so the spinner NEVER re-opens in a loop, refresh wallet, and show Status unknown.
    if (!isStreaming && activePaymentCallIdRef.current) {
      flashedToolCalls.current.add(activePaymentCallIdRef.current);
      activePaymentCallIdRef.current = null;
      clearOverlayTimers();
      onRefreshWalletRef.current();
      setOverlay({
        phase: "unknown",
        sublabel:
          "The chat connection dropped before the reply finished. Check your Transactions tab — the payment may have already succeeded.",
      });
    }
  }, [messages, isStreaming]);

  // If a network/chat error happens while a payment spinner is active, flash "Something went wrong" and stop the loop
  useEffect(() => {
    if (!error) return;
    if (activePaymentCallIdRef.current || overlay.phase === "loading") {
      const failedId =
        activePaymentCallIdRef.current || `netfail_${Date.now()}`;
      flashedToolCalls.current.add(failedId);
      activePaymentCallIdRef.current = null;
      clearOverlayTimers();
      const reason =
        error.message ||
        "Connection interrupted during payment. Check your Transactions tab before retrying.";
      setOverlay({
        phase: "failed",
        sublabel: reason,
      });
      onRefreshWalletRef.current();
      flashTimerRef.current = setTimeout(() => {
        setOverlay({ phase: "idle" });
      }, RESULT_FLASH_MS);
    }
  }, [error, overlay.phase]);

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
    if (!trimmed || isLocked || !sessionVerified) return;
    setInput("");
    void sendMessage({ text: trimmed });
  };

  const handleRequestLimitIncreaseFromCard = (item: {
    serviceId?: string;
    serviceName: string;
    priceDisplay: string;
  }) => {
    if (isLocked || !sessionVerified) return;
    void sendMessage({
      text: `Please request a limit increase so I can buy ${item.serviceName} (${item.priceDisplay}).`,
    });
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
      const currentLimitDisp = formatUsdDisplay(
        BigInt(approval.currentLimitBaseUnits),
      );
      const newLimitDisp = formatUsdDisplay(
        BigInt(approval.proposedLimitBaseUnits),
      );
      // Persist the owner's passkey approval decision & on-chain tx hash
      await fetch("/api/wallet/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: approval.id,
          kind: "limit_increase",
          itemName: `Limit increase (${approval.serviceName})`,
          amountBaseUnits: approval.proposedLimitBaseUnits,
          amountDisplay: newLimitDisp,
          status: "approved",
          createdAt: approval.createdAt,
          reason: `Approved by owner with passkey (${currentLimitDisp} → ${newLimitDisp}).`,
          txHash: res.hash,
          limitDecision: "approved",
          previousLimitDisplay: currentLimitDisp,
          proposedLimitDisplay: newLimitDisp,
        }),
      }).catch(() => {});
      onRefreshWallet();
      void sendMessage({
        text: `Daily limit approved (${newLimitDisp}). Please retry buying ${approval.serviceName}.`,
      });
    } finally {
      setApprovingId(null);
    }
  };

  const handleDecline = (approval: PendingApproval) => {
    setResolvedApprovals((prev) => ({ ...prev, [approval.id]: "declined" }));
    onPendingApprovalChange(null);
    const currentLimitDisp = formatUsdDisplay(
      BigInt(approval.currentLimitBaseUnits),
    );
    const proposedLimitDisp = formatUsdDisplay(
      BigInt(approval.proposedLimitBaseUnits),
    );
    void fetch("/api/wallet/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: approval.id,
        kind: "limit_increase",
        itemName: `Limit increase (${approval.serviceName})`,
        amountBaseUnits: approval.proposedLimitBaseUnits,
        amountDisplay: proposedLimitDisp,
        status: "blocked",
        createdAt: approval.createdAt,
        reason: `Declined by owner — daily limit stayed at ${currentLimitDisp}.`,
        limitDecision: "declined",
        previousLimitDisplay: currentLimitDisp,
        proposedLimitDisplay: proposedLimitDisp,
      }),
    })
      .then(() => onRefreshWallet())
      .catch(() => {});
  };

  return (
    <>
      <TransactionOverlay
        state={overlay}
        onDismissUnknown={() => {
          if (activePaymentCallIdRef.current) {
            flashedToolCalls.current.add(activePaymentCallIdRef.current);
          }
          // Mark any currently-incomplete buy_service parts as dismissed so the overlay never re-opens for them
          for (const msg of messages) {
            for (const part of msg.parts) {
              if (part.type !== "tool-buy_service") continue;
              const tp = part as unknown as { toolCallId?: string; state?: string };
              if (tp.state !== "output-available") {
                flashedToolCalls.current.add(
                  tp.toolCallId ?? `${msg.id}-buy_service`,
                );
              }
            }
          }
          activePaymentCallIdRef.current = null;
          clearOverlayTimers();
          setOverlay({ phase: "idle" });
          onRefreshWalletRef.current();
        }}
      />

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
      <div
        ref={messagesContainerRef}
        className="flex max-h-[380px] flex-col gap-3 overflow-y-auto pr-0.5"
      >
        {messages.length === 0 && (
          <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
            Ask the agent to check your allowance or buy live Stellar Testnet
            data. Payments over your daily cap are rejected on-chain by your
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
                    className={`rounded-xl px-3.5 py-2.5 text-[14px] ${
                      isUser
                        ? "max-w-[88%] self-end whitespace-pre-wrap bg-[#24367f] text-white"
                        : "text-[#121738]"
                    }`}
                    style={!isUser ? { background: "var(--bg)" } : undefined}
                  >
                    {isUser ? part.text : <ChatMarkdown text={part.text} />}
                  </div>
                );
              }

              if (part.type === "tool-buy_service") {
                const tp = part as unknown as {
                  state?: string;
                  output?: BuyServiceToolOutput;
                };
                if (tp.state !== "output-available") {
                  return (
                    <div
                      key={idx}
                      className="rounded-xl border px-3.5 py-2.5 text-[13px]"
                      style={{ borderColor: "var(--border)", color: "var(--text-muted)" }}
                    >
                      Processing payment...
                    </div>
                  );
                }
                return (
                  <TransactionResultCard
                    key={idx}
                    output={tp.output ?? {}}
                    allowance={allowance}
                    disabled={isLocked || !sessionVerified}
                    onRequestLimitIncrease={handleRequestLimitIncreaseFromCard}
                  />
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

        {isStreaming && overlay.phase === "idle" && (
          <div
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-2 self-start rounded-full border px-3 py-1.5 text-[12px] font-medium"
            style={{
              borderColor: "var(--border)",
              background: "var(--bg)",
              color: "var(--text-muted)",
            }}
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#24367f]" aria-hidden="true" />
            <span>Checking wallet allowance...</span>
          </div>
        )}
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
            disabled={!sessionVerified || isLocked}
            onClick={() => setInput(s.prompt)}
            className="btn-chip min-h-[38px] px-3.5 text-[13px] font-medium"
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
          disabled={!sessionVerified || isLocked}
          placeholder="Ask the agent to buy data..."
          aria-label="Message the agent"
          className="min-h-[44px] flex-1 rounded-full border px-4 text-[14px]"
          style={{ borderColor: "var(--border)", background: "var(--bg)" }}
        />
        <button
          type="submit"
          disabled={!sessionVerified || isLocked || !input.trim()}
          className="btn-glass btn-glass-primary px-5 text-[14px]"
        >
          {isLocked ? "..." : "Send"}
        </button>
      </form>
      </div>
    </>
  );
}
