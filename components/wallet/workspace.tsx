"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Bot,
  Check,
  Copy,
  ExternalLink,
  LogOut,
  RefreshCw,
  Settings,
  Wallet,
} from "lucide-react";
import { APP_CONFIG, STELLAR_CONFIG, explorerContractUrl } from "@/lib/config";
import { formatUsdDisplay } from "@/lib/stellar/amounts";
import { formatRelativeTime, truncateMiddle } from "@/lib/stellar/format";
import {
  connectPasskeyWallet,
  createPasskeyWallet,
  disconnectWallet,
  establishVerifiedSession,
  formatPasskeyError,
  isWebAuthnSupported,
} from "@/lib/wallet/client";
import type {
  ActivityItem,
  AgentAllowanceStatus,
  PendingApproval,
} from "@/lib/wallet/types";
import { HomeLanding } from "@/components/home/home-landing";
import { PocketCard } from "@/components/wallet/pocket-card";
import {
  AgentLimitSheet,
  ReceiptSheet,
  ReceiveSheet,
  SendSheet,
} from "@/components/wallet/sheets";
import { AgentChat } from "@/components/agent/agent-chat";

type TabKey = "wallet" | "agent" | "activity" | "settings";
type ActivityFilter = "all" | "you" | "agent" | "blocked";

export function PocketCapWorkspace() {
  const [booting, setBooting] = useState(true);
  const [passkeySupported, setPasskeySupported] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [credentialId, setCredentialId] = useState<string | undefined>(undefined);
  const [sessionVerified, setSessionVerified] = useState(false);

  const [activeTab, setActiveTab] = useState<TabKey>("wallet");
  const [filter, setFilter] = useState<ActivityFilter>("all");

  const [balanceBaseUnits, setBalanceBaseUnits] = useState<bigint>(0n);
  const [allowance, setAllowance] = useState<AgentAllowanceStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [onChainActivity, setOnChainActivity] = useState<ActivityItem[]>([]);
  const [localActivity, setLocalActivity] = useState<ActivityItem[]>([]);
  const [pendingApproval, setPendingApproval] = useState<PendingApproval | null>(null);

  const [copiedAddr, setCopiedAddr] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Sheets
  const [sendOpen, setSendOpen] = useState(false);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [limitSheetMode, setLimitSheetMode] = useState<"edit" | "revoke" | null>(null);
  const [selectedReceipt, setSelectedReceipt] = useState<ActivityItem | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 4000);
  }, []);

  const refreshWalletData = useCallback(async (address: string) => {
    setStatusLoading(true);
    try {
      const [statusRes, histRes] = await Promise.all([
        fetch(`/api/wallet/status?address=${encodeURIComponent(address)}`, {
          cache: "no-store",
        }),
        fetch(`/api/wallet/history?address=${encodeURIComponent(address)}`, {
          cache: "no-store",
        }),
      ]);

      if (statusRes.ok) {
        const sData = (await statusRes.json()) as {
          balanceBaseUnits?: string;
          allowance?: AgentAllowanceStatus;
        };
        if (sData.balanceBaseUnits) {
          setBalanceBaseUnits(BigInt(sData.balanceBaseUnits));
        }
        if (sData.allowance) {
          setAllowance(sData.allowance);
        }
      } else {
        showToast("Could not refresh wallet balance from Stellar Testnet.");
      }

      if (histRes.ok) {
        const hData = (await histRes.json()) as { items?: ActivityItem[] };
        if (Array.isArray(hData.items)) {
          setOnChainActivity(hData.items);
        }
      }
    } catch {
      showToast("Network error while refreshing Stellar Testnet status.");
    } finally {
      setStatusLoading(false);
    }
  }, [showToast]);

  // Silent restore on initial mount (W1: reload keeps same address)
  useEffect(() => {
    setPasskeySupported(isWebAuthnSupported());
    let cancelled = false;
    (async () => {
      try {
        const [restored, sessionRes] = await Promise.all([
          connectPasskeyWallet(false).catch(() => null),
          fetch("/api/auth/session", { cache: "no-store" })
            .then((r) => r.json() as Promise<{ authenticated?: boolean; walletAddress?: string | null }>)
            .catch(() => ({ authenticated: false, walletAddress: null })),
        ]);
        if (cancelled) return;
        const addr = restored?.contractId ?? sessionRes.walletAddress ?? null;
        if (addr) {
          setWalletAddress(addr);
          setCredentialId(restored?.credentialId);
          setSessionVerified(
            Boolean(sessionRes.authenticated && sessionRes.walletAddress === addr),
          );
          await refreshWalletData(addr);
        }
      } finally {
        if (!cancelled) setBooting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshWalletData]);

  const handleCreateWallet = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const created = await createPasskeyWallet();
      setWalletAddress(created.contractId);
      setCredentialId(created.credentialId);
      setSessionVerified(created.sessionVerified);
      if (created.sessionWarning) {
        showToast(created.sessionWarning);
      } else {
        showToast("Wallet created on Stellar Testnet");
      }
      await refreshWalletData(created.contractId);
    } catch (err) {
      setAuthError(formatPasskeyError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignIn = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const connected = await connectPasskeyWallet(true);
      if (!connected) {
        setAuthError("No passkey wallet was selected.");
        return;
      }
      setWalletAddress(connected.contractId);
      setCredentialId(connected.credentialId);
      const session = await establishVerifiedSession(
        connected.contractId,
        connected.credentialId,
      );
      setSessionVerified(session.ok);
      if (!session.ok) {
        showToast(session.error);
      }
      await refreshWalletData(connected.contractId);
    } catch (err) {
      setAuthError(formatPasskeyError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVerifySession = async () => {
    if (!walletAddress) return;
    const res = await establishVerifiedSession(walletAddress, credentialId);
    if (res.ok) {
      setSessionVerified(true);
      showToast("Passkey session verified");
    } else {
      showToast(res.error);
    }
  };

  const handleSignOut = async () => {
    await disconnectWallet();
    setWalletAddress(null);
    setCredentialId(undefined);
    setSessionVerified(false);
    setBalanceBaseUnits(0n);
    setAllowance(null);
    setOnChainActivity([]);
    setLocalActivity([]);
    setPendingApproval(null);
    setActiveTab("wallet");
  };

  const handleCopyAddress = async () => {
    if (!walletAddress) return;
    try {
      await navigator.clipboard.writeText(walletAddress);
      setCopiedAddr(true);
      setTimeout(() => setCopiedAddr(false), 1400);
    } catch {
      showToast("Could not copy address to clipboard.");
    }
  };

  const appendLocalActivity = useCallback((item: ActivityItem) => {
    setLocalActivity((prev) => {
      if (prev.some((x) => x.id === item.id || (item.txHash && x.txHash === item.txHash))) {
        return prev;
      }
      return [item, ...prev];
    });
  }, []);

  // Merge local + on-chain activity deduplicated by txHash
  const mergedActivity: ActivityItem[] = (() => {
    const seenHashes = new Set<string>();
    const combined: ActivityItem[] = [];
    for (const item of localActivity) {
      if (item.txHash) seenHashes.add(item.txHash);
      combined.push(item);
    }
    for (const item of onChainActivity) {
      if (item.txHash && seenHashes.has(item.txHash)) continue;
      combined.push(item);
    }
    return combined.sort(
      (a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp),
    );
  })();

  const filteredActivity = mergedActivity.filter((item) => {
    if (filter === "all") return true;
    if (filter === "blocked") return item.status === "blocked";
    if (filter === "agent") return item.actor === "agent";
    return item.actor === "you" || item.actor === "received";
  });

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-[14px]" style={{ color: "var(--text-muted)" }}>
          Loading {APP_CONFIG.name}...
        </div>
      </div>
    );
  }

  if (!walletAddress) {
    return (
      <HomeLanding
        busy={authBusy}
        error={authError}
        passkeySupported={passkeySupported}
        onCreateWallet={handleCreateWallet}
        onSignIn={handleSignIn}
      />
    );
  }

  const navItems: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
    { key: "wallet", label: "Wallet", icon: <Wallet className="h-4 w-4" /> },
    { key: "agent", label: "Agent", icon: <Bot className="h-4 w-4" /> },
    { key: "activity", label: "Activity", icon: <Activity className="h-4 w-4" /> },
    { key: "settings", label: "Settings", icon: <Settings className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen pb-24 lg:pb-8">
      {toast && (
        <div
          role="status"
          className="fixed top-4 right-4 z-50 rounded-full bg-[#121738] px-4 py-2.5 text-[13px] font-medium text-white shadow-lg"
        >
          {toast}
        </div>
      )}

      <main className="mx-auto grid max-w-[1240px] grid-cols-1 items-start gap-6 px-4 pt-6 sm:px-6 lg:grid-cols-[180px_minmax(0,1fr)_390px]">
        {/* Left Navigation Rail (Desktop) */}
        <aside className="hidden flex-col gap-1.5 pt-1 lg:flex">
          <div className="font-display flex items-center gap-2.5 px-3 pt-1 pb-5 text-[20px] font-bold text-[#24367f]">
            <span
              className="relative inline-block h-7 w-7 rounded-[8px_8px_12px_12px] bg-[#24367f]"
              aria-hidden="true"
            >
              <span className="stitch-line absolute top-[7px] right-1 left-1" />
            </span>
            <span>{APP_CONFIG.name}</span>
          </div>

          {navItems.map((item) => {
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className="flex min-h-[44px] items-center gap-2.5 rounded-[10px] border px-3.5 text-left text-[15px] transition-all"
                style={{
                  background: active ? "var(--surface)" : "transparent",
                  borderColor: active ? "var(--border)" : "transparent",
                  color: active ? "var(--text)" : "var(--text-muted)",
                  fontWeight: active ? 600 : 500,
                }}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}

          <div
            className="mt-6 rounded-[10px] px-3 py-2.5 text-[13px]"
            style={{ background: "var(--surface-subtle)", color: "var(--text-muted)" }}
          >
            {APP_CONFIG.networkLabel} only. No real money.
          </div>
        </aside>

        {/* Center Column (hidden on mobile when Agent tab is selected so Agent opens immediately at top) */}
        <section
          className={`rounded-[14px] border p-4 sm:p-6 ${
            activeTab === "agent" ? "hidden lg:block" : "block"
          }`}
          style={{ borderColor: "var(--border)", background: "var(--surface)" }}
        >
          {/* Mobile header */}
          <div className="mb-4 flex items-center justify-between lg:hidden">
            <div className="font-display flex items-center gap-2 text-[18px] font-bold text-[#24367f]">
              <span className="relative inline-block h-6 w-6 rounded-[7px_7px_10px_10px] bg-[#24367f]">
                <span className="stitch-line absolute top-[6px] right-1 left-1" />
              </span>
              <span>{APP_CONFIG.name}</span>
            </div>
            <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>
              Testnet
            </span>
          </div>

          {activeTab === "settings" ? (
            <div className="space-y-4">
              <h1 className="font-display text-[24px] font-bold">Settings</h1>
              <div
                className="space-y-3 rounded-xl border p-4 text-[13px]"
                style={{ borderColor: "var(--border)", background: "var(--bg)" }}
              >
                <div>
                  <div className="font-semibold">Smart-account address</div>
                  <div className="mt-0.5 break-all font-mono text-[12px]" style={{ color: "var(--text-muted)" }}>
                    {walletAddress}
                  </div>
                </div>
                <div>
                  <div className="font-semibold">Network</div>
                  <div style={{ color: "var(--text-muted)" }}>
                    {APP_CONFIG.networkLabel} ({STELLAR_CONFIG.rpcUrl})
                  </div>
                </div>
                <div>
                  <div className="font-semibold">Spending-limit policy contract</div>
                  <div className="mt-0.5 break-all font-mono text-[12px]" style={{ color: "var(--text-muted)" }}>
                    {STELLAR_CONFIG.spendingLimitPolicyAddress}
                  </div>
                </div>
                <a
                  href={explorerContractUrl(walletAddress)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold underline"
                  style={{ color: "var(--link)" }}
                >
                  Inspect wallet on stellar.expert
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          ) : (
            <>
              {/* Balance header (hidden on mobile Activity tab so Activity opens right at the top) */}
              <div
                className={`mb-5 flex flex-wrap items-start justify-between gap-4 ${
                  activeTab === "activity" ? "hidden lg:flex" : "flex"
                }`}
              >
                <div>
                  <div className="mb-1 flex items-center gap-2 text-[14px]" style={{ color: "var(--text-muted)" }}>
                    <span>Wallet balance</span>
                    <button
                      type="button"
                      aria-label="Refresh balance"
                      onClick={() => void refreshWalletData(walletAddress)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-black/5"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${statusLoading ? "animate-spin" : ""}`}
                      />
                    </button>
                  </div>
                  <div className="font-display tabular-nums text-[42px] leading-[1.05] font-semibold tracking-[-0.02em] sm:text-[56px]">
                    {formatUsdDisplay(balanceBaseUnits)}
                    <span
                      className="ml-1.5 text-[18px] font-medium"
                      style={{ color: "var(--text-muted)" }}
                    >
                      USDC
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCopyAddress}
                  title="Wallet active — click to copy address"
                  className="btn-glass btn-glass-secondary tabular-nums px-3.5 text-[13px]"
                >
                  <span className="active-dot" aria-label="Active" />
                  <span>{copiedAddr ? "Copied" : truncateMiddle(walletAddress, 6, 4)}</span>
                  {copiedAddr ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 opacity-70" />
                  )}
                </button>
              </div>

              {/* Action row (hidden on mobile Activity tab) */}
              <div
                className={`mb-6 flex flex-wrap gap-2.5 ${
                  activeTab === "activity" ? "hidden lg:flex" : "flex"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSendOpen(true)}
                  className="btn-glass btn-glass-primary"
                >
                  Send
                </button>
                <button
                  type="button"
                  onClick={() => setReceiveOpen(true)}
                  className="btn-glass btn-glass-secondary"
                >
                  Receive
                </button>
                <button
                  type="button"
                  onClick={() => setReceiveOpen(true)}
                  className="btn-glass btn-glass-secondary"
                >
                  Get test USDC
                </button>
              </div>

              {/* Activity section */}
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-[18px] font-semibold">
                  {activeTab === "activity" ? "Activity" : "Recent activity"}
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {(["all", "you", "agent", "blocked"] as const).map((key) => {
                    const active = filter === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setFilter(key)}
                        className="min-h-[36px] rounded-full border px-3 text-[13px] font-medium capitalize transition-all"
                        style={{
                          background: active ? "var(--text)" : "var(--bg)",
                          color: active ? "var(--surface)" : "var(--text-muted)",
                          borderColor: active ? "var(--text)" : "var(--border)",
                        }}
                      >
                        {key}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t" style={{ borderColor: "var(--border)" }}>
                {filteredActivity.length === 0 ? (
                  <div className="py-10 text-center text-[14px]" style={{ color: "var(--text-muted)" }}>
                    No transactions yet. Tap <strong>Get test USDC</strong> to fund your wallet.
                  </div>
                ) : (
                  filteredActivity.map((row) => (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => setSelectedReceipt(row)}
                      className="grid w-full grid-cols-[1fr_auto_auto] items-center gap-3 border-b px-1.5 py-3.5 text-left transition-colors hover:bg-[#24367f]/[0.04]"
                      style={{ borderColor: "var(--border)" }}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[15px] font-semibold">
                          {row.title}
                        </div>
                        <div className="truncate text-[13px]" style={{ color: "var(--text-muted)" }}>
                          <span className="capitalize">{row.actor}</span> ·{" "}
                          {formatRelativeTime(row.timestamp)}
                          {row.txHash ? ` · ${truncateMiddle(row.txHash, 4, 4)}` : ""}
                        </div>
                      </div>
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[13px] font-semibold"
                        style={{
                          background:
                            row.status === "paid"
                              ? "var(--paid-bg)"
                              : "var(--stop-bg)",
                          color:
                            row.status === "paid" ? "var(--paid)" : "var(--stop)",
                        }}
                      >
                        {row.status === "paid" ? "Paid" : "Blocked"}
                      </span>
                      <div
                        className="tabular-nums min-w-[76px] text-right font-semibold"
                        style={{
                          color:
                            row.actor === "received" ? "var(--paid)" : "var(--text)",
                        }}
                      >
                        {row.actor === "received"
                          ? "+"
                          : row.status === "paid"
                            ? "-"
                            : ""}
                        {formatUsdDisplay(BigInt(row.amountBaseUnits))}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </>
          )}
        </section>

        {/* Right Column: The Pocket + Agent Chat (on mobile: Pocket on Wallet/Agent, AgentChat on Agent tab) */}
        <aside
          className={`flex flex-col gap-4 ${
            activeTab === "agent" || activeTab === "wallet" ? "flex" : "hidden lg:flex"
          }`}
        >
          <PocketCard
            allowance={allowance}
            loading={statusLoading && !allowance}
            pendingApproval={pendingApproval}
            onChangeLimit={() => setLimitSheetMode("edit")}
            onRevoke={() => setLimitSheetMode("revoke")}
          />

          <div className={activeTab === "agent" ? "block" : "hidden lg:block"}>
            <AgentChat
              walletAddress={walletAddress}
              allowance={allowance}
              sessionVerified={sessionVerified}
              onVerifySession={handleVerifySession}
              onActivityEvent={appendLocalActivity}
              onRefreshWallet={() => void refreshWalletData(walletAddress)}
              onPendingApprovalChange={setPendingApproval}
            />
          </div>
        </aside>
      </main>

      {/* Bottom Sign-out Footer */}
      <footer
        className="mx-auto mt-6 flex max-w-[1240px] flex-wrap items-center justify-between gap-4 border-t px-6 pt-5 pb-4"
        style={{ borderColor: "var(--border)" }}
      >
        <div className="text-[13px]" style={{ color: "var(--text-muted)" }}>
          {APP_CONFIG.name} · {APP_CONFIG.networkLabel} only · Passkey-secured smart account
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="btn-glass btn-glass-signout text-[14px]"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign out</span>
        </button>
      </footer>

      {/* Mobile Bottom Navigation (360px+) */}
      <nav
        aria-label="Primary navigation"
        className="fixed right-0 bottom-0 left-0 z-30 grid grid-cols-4 border-t lg:hidden"
        style={{
          background: "var(--surface)",
          borderColor: "var(--border)",
        }}
      >
        {navItems.map((item) => {
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setActiveTab(item.key)}
              className="flex min-h-[56px] flex-col items-center justify-center gap-1 text-[12px] font-medium"
              style={{ color: active ? "#24367f" : "var(--text-muted)" }}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Sheets */}
      <SendSheet
        open={sendOpen}
        onOpenChange={setSendOpen}
        balanceBaseUnits={balanceBaseUnits}
        onSent={(recipient, amountBaseUnits, hash) => {
          appendLocalActivity({
            id: hash,
            timestamp: new Date().toISOString(),
            actor: "you",
            status: "paid",
            title: "Sent USDC",
            counterparty: recipient,
            amountBaseUnits,
            txHash: hash,
          });
          showToast(`Sent ${formatUsdDisplay(BigInt(amountBaseUnits))}`);
          void refreshWalletData(walletAddress);
        }}
      />

      <ReceiveSheet
        open={receiveOpen}
        onOpenChange={setReceiveOpen}
        walletAddress={walletAddress}
        sessionVerified={sessionVerified}
        onVerifySession={handleVerifySession}
        onFunded={(hash, amountBaseUnits) => {
          appendLocalActivity({
            id: hash,
            timestamp: new Date().toISOString(),
            actor: "received",
            status: "paid",
            title: "Testnet funding",
            counterparty: "PocketCap treasury",
            amountBaseUnits,
            txHash: hash,
          });
          showToast(`Received ${formatUsdDisplay(BigInt(amountBaseUnits))} test USDC`);
          void refreshWalletData(walletAddress);
        }}
      />

      <AgentLimitSheet
        open={limitSheetMode !== null}
        onOpenChange={(open) => {
          if (!open) setLimitSheetMode(null);
        }}
        walletAddress={walletAddress}
        allowance={allowance}
        mode={limitSheetMode ?? "edit"}
        onUpdated={(message) => {
          showToast(message);
          void refreshWalletData(walletAddress);
        }}
      />

      <ReceiptSheet
        item={selectedReceipt}
        onClose={() => setSelectedReceipt(null)}
      />
    </div>
  );
}
