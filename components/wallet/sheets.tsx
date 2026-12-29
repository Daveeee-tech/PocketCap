"use client";

import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import QRCode from "qrcode";
import { Check, Copy, ExternalLink, X } from "lucide-react";
import { APP_CONFIG, explorerTxUrl } from "@/lib/config";
import {
  formatBaseUnitsToUsdc,
  formatUsdDisplay,
  parseUsdcToBaseUnits,
} from "@/lib/stellar/amounts";
import { isStellarAddress, truncateMiddle } from "@/lib/stellar/format";
import {
  revokeAgentAccess,
  saveAgentSpendingLimit,
  sendUsdcAsOwner,
} from "@/lib/wallet/client";
import type { ActivityItem, AgentAllowanceStatus } from "@/lib/wallet/types";

function SheetFrame({
  open,
  onOpenChange,
  title,
  description,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-[#121738]/45 backdrop-blur-[2px]" />
        <Dialog.Content
          className="fixed right-0 bottom-0 left-0 z-50 max-h-[90vh] overflow-y-auto rounded-t-[20px] border p-6 sm:top-1/2 sm:right-auto sm:bottom-auto sm:left-1/2 sm:w-full sm:max-w-[460px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[18px]"
          style={{
            background: "var(--surface)",
            borderColor: "var(--border)",
            boxShadow: "var(--shadow-sheet)",
          }}
        >
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="font-display text-[22px] font-bold">
                {title}
              </Dialog.Title>
              {description && (
                <Dialog.Description
                  className="mt-1 text-[13px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  {description}
                </Dialog.Description>
              )}
            </div>
            <Dialog.Close
              aria-label="Close"
              className="flex h-11 w-11 items-center justify-center rounded-full border transition-colors hover:bg-black/5"
              style={{ borderColor: "var(--border)" }}
            >
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/* ---------------- RECEIVE SHEET (W3) ---------------- */
export function ReceiveSheet({
  open,
  onOpenChange,
  walletAddress,
  sessionVerified,
  onVerifySession,
  onFunded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  walletAddress: string;
  sessionVerified: boolean;
  onVerifySession: () => Promise<void> | void;
  onFunded: (hash: string, amountBaseUnits: string) => void;
}) {
  const [qrUrl, setQrUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [funding, setFunding] = useState(false);
  const [faucetMsg, setFaucetMsg] = useState<string | null>(null);
  const [faucetHash, setFaucetHash] = useState<string | null>(null);
  const [faucetErr, setFaucetErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !walletAddress) return;
    QRCode.toDataURL(walletAddress, {
      width: 200,
      margin: 1,
      color: { dark: "#121738", light: "#ffffff" },
    })
      .then(setQrUrl)
      .catch(() => setQrUrl(""));
  }, [open, walletAddress]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(walletAddress);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setFaucetErr("Could not copy address to clipboard.");
    }
  };

  const handleVerifyClick = async () => {
    setVerifying(true);
    setFaucetErr(null);
    try {
      await onVerifySession();
    } finally {
      setVerifying(false);
    }
  };

  const handleGetTestUsdc = async () => {
    setFunding(true);
    setFaucetErr(null);
    setFaucetMsg(null);
    setFaucetHash(null);
    try {
      const res = await fetch("/api/wallet/faucet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: walletAddress }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        hash?: string;
        amountBaseUnits?: string;
        amountDisplay?: string;
        error?: string;
        treasuryAddress?: string;
      };
      if (!res.ok || !data.success || !data.hash) {
        const extra = data.treasuryAddress
          ? ` Treasury address: ${data.treasuryAddress}`
          : "";
        setFaucetErr((data.error ?? "Could not send test USDC.") + extra);
      } else {
        setFaucetMsg(`Sent ${data.amountDisplay ?? "$10.00"} Testnet USDC.`);
        setFaucetHash(data.hash);
        onFunded(data.hash, data.amountBaseUnits ?? "100000000");
      }
    } catch (err) {
      setFaucetErr(err instanceof Error ? err.message : "Faucet request failed.");
    } finally {
      setFunding(false);
    }
  };

  return (
    <SheetFrame
      open={open}
      onOpenChange={onOpenChange}
      title="Receive USDC"
      description="Share your smart-account address or claim free Stellar Testnet USDC."
    >
      <div className="flex flex-col items-center gap-4">
        {qrUrl ? (
          <div className="rounded-2xl border bg-white p-3" style={{ borderColor: "var(--border)" }}>
            <img
              src={qrUrl}
              alt={`QR code for ${walletAddress}`}
              width={184}
              height={184}
            />
          </div>
        ) : (
          <div className="h-[208px] w-[208px] animate-pulse rounded-2xl bg-black/5" />
        )}

        <div
          className="w-full rounded-xl border p-3.5 text-[13px]"
          style={{ borderColor: "var(--border)", background: "var(--bg)" }}
        >
          <div className="mb-1 font-semibold">Wallet address</div>
          <div className="break-all font-mono text-[12px]" style={{ color: "var(--text-muted)" }}>
            {walletAddress}
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="btn-glass btn-glass-secondary mt-3 w-full text-[14px]"
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            <span>{copied ? "Address copied" : "Copy address"}</span>
          </button>
        </div>

        <p
          className="w-full rounded-xl border px-3.5 py-2.5 text-[13px]"
          style={{ borderColor: "var(--border)", color: "var(--text-muted)" }}
        >
          Note: this is a smart-account contract address (<code className="font-mono">C...</code>).
          The sender&apos;s wallet must support Stellar contract addresses.
        </p>

        <div className="w-full border-t pt-4" style={{ borderColor: "var(--border)" }}>
          {sessionVerified ? (
            <button
              type="button"
              disabled={funding}
              onClick={handleGetTestUsdc}
              className="btn-glass btn-glass-primary w-full"
            >
              {funding ? "Sending test USDC..." : "Get test USDC ($10.00)"}
            </button>
          ) : (
            <div className="space-y-2.5">
              <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                Verify your passkey once to claim free Stellar Testnet USDC for
                this wallet.
              </p>
              <button
                type="button"
                disabled={verifying}
                onClick={handleVerifyClick}
                className="btn-glass btn-glass-primary w-full"
              >
                {verifying ? "Verifying passkey..." : "Verify with passkey"}
              </button>
            </div>
          )}

          {faucetMsg && (
            <div
              className="mt-3 rounded-xl px-3.5 py-2.5 text-[13px]"
              style={{ background: "var(--paid-bg)", color: "var(--paid)" }}
            >
              <div className="font-semibold">{faucetMsg}</div>
              {faucetHash && (
                <a
                  href={explorerTxUrl(faucetHash)}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-flex items-center gap-1 underline"
                >
                  View on stellar.expert ({truncateMiddle(faucetHash)})
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          )}

          {faucetErr && (
            <div
              role="alert"
              className="mt-3 rounded-xl px-3.5 py-2.5 text-[13px] break-all"
              style={{ background: "var(--stop-bg)", color: "var(--stop)" }}
            >
              {faucetErr}
            </div>
          )}
        </div>
      </div>
    </SheetFrame>
  );
}

/* ---------------- SEND SHEET (W4) ---------------- */
export function SendSheet({
  open,
  onOpenChange,
  balanceBaseUnits,
  onSent,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  balanceBaseUnits: bigint;
  onSent: (recipient: string, amountBaseUnits: string, hash: string) => void;
}) {
  const [step, setStep] = useState<"form" | "review" | "done">("form");
  const [recipient, setRecipient] = useState("");
  const [amount, setAmount] = useState("");
  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);

  const reset = () => {
    setStep("form");
    setRecipient("");
    setAmount("");
    setError(null);
    setTxHash(null);
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const handleReview = async () => {
    setError(null);
    const trimmed = recipient.trim();
    if (!isStellarAddress(trimmed)) {
      setError("Enter a valid Stellar address starting with G or C.");
      return;
    }

    let units: bigint;
    try {
      units = parseUsdcToBaseUnits(amount);
    } catch {
      setError("Enter a valid USDC amount (up to 7 decimal places).");
      return;
    }
    if (units <= 0n) {
      setError("Amount must be greater than $0.00.");
      return;
    }
    if (units > balanceBaseUnits) {
      setError(
        `Amount exceeds your current balance (${formatUsdDisplay(balanceBaseUnits)}).`,
      );
      return;
    }

    // Check USDC trustline for classic G... accounts
    if (trimmed.startsWith("G")) {
      setChecking(true);
      try {
        const res = await fetch(
          `/api/wallet/check-recipient?address=${encodeURIComponent(trimmed)}`,
        );
        const data = (await res.json()) as {
          hasUsdcTrustline?: boolean;
          reason?: string;
        };
        if (!res.ok || !data.hasUsdcTrustline) {
          setError(
            data.reason ??
              "This account does not have a Testnet USDC trustline yet.",
          );
          return;
        }
      } catch {
        setError("Could not check recipient trustline. Try again.");
        return;
      } finally {
        setChecking(false);
      }
    }

    setStep("review");
  };

  const handleConfirmSend = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const units = parseUsdcToBaseUnits(amount);
      const numericAmount = Number(formatBaseUnitsToUsdc(units, { minDecimals: 0 }));
      const result = await sendUsdcAsOwner(recipient.trim(), numericAmount);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setTxHash(result.hash);
      setStep("done");
      onSent(recipient.trim(), units.toString(), result.hash);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SheetFrame
      open={open}
      onOpenChange={handleOpenChange}
      title={
        step === "form"
          ? "Send USDC"
          : step === "review"
            ? "Review transfer"
            : "Transfer sent"
      }
      description={
        step === "form"
          ? `Available: ${formatUsdDisplay(balanceBaseUnits)} USDC`
          : undefined
      }
    >
      {step === "form" && (
        <div className="space-y-4">
          <div>
            <label htmlFor="send-to" className="mb-1.5 block text-[13px] font-semibold">
              Recipient address (G... or C...)
            </label>
            <input
              id="send-to"
              type="text"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              placeholder="G... or C..."
              className="min-h-[44px] w-full rounded-[8px] border px-3 text-[14px]"
              style={{ borderColor: "var(--border)", background: "var(--bg)" }}
            />
          </div>

          <div>
            <label htmlFor="send-amt" className="mb-1.5 block text-[13px] font-semibold">
              Amount (USDC)
            </label>
            <input
              id="send-amt"
              type="text"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.50"
              className="tabular-nums min-h-[44px] w-full rounded-[8px] border px-3 text-[15px]"
              style={{ borderColor: "var(--border)", background: "var(--bg)" }}
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl px-3.5 py-2.5 text-[13px]"
              style={{ background: "var(--stop-bg)", color: "var(--stop)" }}
            >
              {error}
            </p>
          )}

          <button
            type="button"
            disabled={checking}
            onClick={handleReview}
            className="btn-glass btn-glass-primary w-full"
          >
            {checking ? "Checking recipient..." : "Review transfer"}
          </button>
        </div>
      )}

      {step === "review" && (
        <div className="space-y-4">
          <div
            className="space-y-2.5 rounded-xl border p-4 text-[14px]"
            style={{ borderColor: "var(--border)", background: "var(--bg)" }}
          >
            <div className="font-semibold">What will happen</div>
            <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
              Your smart account will send{" "}
              <strong style={{ color: "var(--text)" }}>
                {formatUsdDisplay(parseUsdcToBaseUnits(amount))} USDC
              </strong>{" "}
              to <span className="font-mono">{truncateMiddle(recipient.trim(), 8, 6)}</span>{" "}
              using your owner passkey. Network fee is sponsored on Testnet.
            </p>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl px-3.5 py-2.5 text-[13px]"
              style={{ background: "var(--stop-bg)", color: "var(--stop)" }}
            >
              {error}
            </p>
          )}

          <div className="flex gap-2.5">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setStep("form")}
              className="btn-glass btn-glass-secondary flex-1"
            >
              Back
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleConfirmSend}
              className="btn-glass btn-glass-primary flex-1"
            >
              {submitting ? "Signing..." : "Send with passkey"}
            </button>
          </div>
        </div>
      )}

      {step === "done" && txHash && (
        <div className="space-y-4">
          <div
            className="rounded-xl p-4 text-[14px]"
            style={{ background: "var(--paid-bg)", color: "var(--paid)" }}
          >
            <div className="font-semibold">
              Sent {formatUsdDisplay(parseUsdcToBaseUnits(amount))} USDC
            </div>
            <a
              href={explorerTxUrl(txHash)}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1.5 text-[13px] underline"
            >
              View transaction ({truncateMiddle(txHash)})
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
          <button
            type="button"
            onClick={() => handleOpenChange(false)}
            className="btn-glass btn-glass-primary w-full"
          >
            Done
          </button>
        </div>
      )}
    </SheetFrame>
  );
}

/* ---------------- AGENT LIMIT SHEET (W6) ---------------- */
export function AgentLimitSheet({
  open,
  onOpenChange,
  walletAddress,
  allowance,
  mode,
  onUpdated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  walletAddress: string;
  allowance: AgentAllowanceStatus | null;
  mode: "edit" | "revoke";
  onUpdated: (message: string, hash: string) => void;
}) {
  const [selectedUsdc, setSelectedUsdc] = useState<string>("1");
  const [useExpiry, setUseExpiry] = useState<boolean>(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && allowance?.enabled && allowance.limitBaseUnits !== "0") {
      setSelectedUsdc(
        formatBaseUnitsToUsdc(BigInt(allowance.limitBaseUnits), { minDecimals: 0 }),
      );
    } else if (open) {
      setSelectedUsdc("1");
    }
    setError(null);
  }, [open, allowance]);

  const handleSave = async () => {
    setError(null);
    let limitUnits: bigint;
    try {
      limitUnits = parseUsdcToBaseUnits(selectedUsdc);
    } catch {
      setError("Enter a valid daily limit in USDC.");
      return;
    }
    if (limitUnits <= 0n) {
      setError("Daily limit must be greater than $0.00.");
      return;
    }

    setBusy(true);
    try {
      const res = await saveAgentSpendingLimit({
        walletAddress,
        limitBaseUnits: limitUnits,
        existingRuleId: allowance?.enabled ? allowance.ruleId : null,
        useSevenDayExpiry: useExpiry,
        currentLedger: allowance?.currentLedger ?? 0,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onUpdated(
        `Daily limit set to ${formatUsdDisplay(limitUnits)}`,
        res.hash,
      );
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async () => {
    if (allowance?.ruleId === null || allowance?.ruleId === undefined) return;
    setBusy(true);
    setError(null);
    try {
      const res = await revokeAgentAccess(allowance.ruleId);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onUpdated("Agent key revoked", res.hash);
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SheetFrame
      open={open}
      onOpenChange={onOpenChange}
      title={mode === "revoke" ? "Revoke agent key" : "Agent daily limit"}
      description={
        mode === "revoke"
          ? "Revoking removes the entire agent rule on-chain so the agent key can no longer spend USDC."
          : "Enforced on-chain in a rolling 24-hour window. The agent can only transfer USDC."
      }
    >
      {mode === "revoke" ? (
        <div className="space-y-4">
          <div
            className="rounded-xl border p-4 text-[13px]"
            style={{
              borderColor: "rgba(190, 52, 42, 0.3)",
              background: "var(--stop-bg)",
              color: "var(--stop)",
            }}
          >
            This removes the agent key and spending limit together. Future agent
            payments will fail on-chain until you add a new daily limit.
          </div>

          {error && (
            <p role="alert" className="text-[13px]" style={{ color: "var(--stop)" }}>
              {error}
            </p>
          )}

          <div className="flex gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => onOpenChange(false)}
              className="btn-glass btn-glass-secondary flex-1"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleRevoke}
              className="btn-glass btn-glass-signout flex-1"
            >
              {busy ? "Revoking..." : "Revoke with passkey"}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {APP_CONFIG.limitPresetsUsdc.map((preset) => {
              const active = Number(selectedUsdc) === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setSelectedUsdc(String(preset))}
                  className="tabular-nums min-h-[44px] cursor-pointer rounded-[10px] border text-[15px] font-semibold transition-all duration-150 hover:-translate-y-0.5 hover:border-[#24367f] hover:bg-[#24367f]/10 hover:text-[#24367f] hover:shadow-[0_6px_14px_rgba(36,54,127,0.12)] active:translate-y-0 active:scale-[0.97]"
                  style={{
                    borderColor: active ? "#f5b32e" : "var(--border)",
                    background: active ? "rgba(245, 179, 46, 0.2)" : "var(--bg)",
                  }}
                >
                  ${preset}
                </button>
              );
            })}
          </div>

          <div>
            <label htmlFor="custom-limit" className="mb-1.5 block text-[13px] font-semibold">
              Custom limit (USDC per 24 hours)
            </label>
            <input
              id="custom-limit"
              type="text"
              inputMode="decimal"
              value={selectedUsdc}
              onChange={(e) => setSelectedUsdc(e.target.value)}
              className="tabular-nums min-h-[44px] w-full rounded-[8px] border px-3 text-[15px]"
              style={{ borderColor: "var(--border)", background: "var(--bg)" }}
            />
          </div>

          {!allowance?.enabled && (
            <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-[14px]">
              <input
                type="checkbox"
                checked={useExpiry}
                onChange={(e) => setUseExpiry(e.target.checked)}
                className="h-4 w-4 accent-[#24367f]"
              />
              <span>Expire agent key automatically after 7 days</span>
            </label>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-xl px-3.5 py-2.5 text-[13px]"
              style={{ background: "var(--stop-bg)", color: "var(--stop)" }}
            >
              {error}
            </p>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={handleSave}
            className="btn-glass btn-glass-gold w-full"
          >
            {busy
              ? "Confirming passkey..."
              : allowance?.enabled
                ? "Update limit with passkey"
                : "Enable agent key with passkey"}
          </button>
        </div>
      )}
    </SheetFrame>
  );
}

/* ---------------- RECEIPT DRAWER (W5) ---------------- */
export function ReceiptSheet({
  item,
  onClose,
}: {
  item: ActivityItem | null;
  onClose: () => void;
}) {
  return (
    <SheetFrame
      open={Boolean(item)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={item?.title ?? "Receipt"}
      description={item ? new Date(item.timestamp).toLocaleString() : undefined}
    >
      {item && (
        <div className="space-y-3 text-[14px]">
          <div
            className="flex items-center justify-between rounded-xl border p-3.5"
            style={{ borderColor: "var(--border)", background: "var(--bg)" }}
          >
            <span style={{ color: "var(--text-muted)" }}>Amount</span>
            <strong className="tabular-nums text-[18px]">
              {item.actor === "received" ? "+" : item.status === "paid" ? "-" : ""}
              {formatUsdDisplay(BigInt(item.amountBaseUnits))} USDC
            </strong>
          </div>

          <div
            className="space-y-2 rounded-xl border p-3.5 text-[13px]"
            style={{ borderColor: "var(--border)" }}
          >
            <div className="flex justify-between">
              <span style={{ color: "var(--text-muted)" }}>Status</span>
              <strong
                style={{
                  color: item.status === "paid" ? "var(--paid)" : "var(--stop)",
                }}
              >
                {item.status === "paid" ? "Paid" : "Blocked"}
              </strong>
            </div>
            <div className="flex justify-between">
              <span style={{ color: "var(--text-muted)" }}>Who</span>
              <strong className="capitalize">{item.actor}</strong>
            </div>
            <div className="flex justify-between gap-4">
              <span style={{ color: "var(--text-muted)" }}>Counterparty</span>
              <span className="font-mono text-[12px]">
                {truncateMiddle(item.counterparty, 8, 6)}
              </span>
            </div>
          </div>

          {item.txHash ? (
            <a
              href={explorerTxUrl(item.txHash)}
              target="_blank"
              rel="noreferrer"
              className="btn-glass btn-glass-primary w-full text-[14px]"
            >
              <span>View on stellar.expert</span>
              <ExternalLink className="h-4 w-4" />
            </a>
          ) : (
            <div
              className="rounded-xl p-3.5 text-[13px]"
              style={{ background: "var(--stop-bg)", color: "var(--stop)" }}
            >
              <div className="font-semibold">
                Blocked at simulation{item.errorCode ? ` (error ${item.errorCode})` : ""}
              </div>
              <p className="mt-1">
                {item.errorMessage ??
                  "The smart account refused this payment before submission, so there is no on-chain transaction hash."}
              </p>
            </div>
          )}
        </div>
      )}
    </SheetFrame>
  );
}
