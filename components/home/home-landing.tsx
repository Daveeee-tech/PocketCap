"use client";

import { useEffect, useRef, useState } from "react";
import { APP_CONFIG } from "@/lib/config";

interface HomeLandingProps {
  busy: boolean;
  error: string | null;
  passkeySupported: boolean;
  onCreateWallet: () => void;
  onSignIn: () => void;
}

const CHAPTERS = [
  {
    id: 1 as const,
    step: "01 · Passkey sign-up",
    title: "Create your smart wallet in seconds",
    copy: 'Tap "Create wallet with passkey" and confirm with Face ID, Touch ID, or device PIN. No seed phrase to write down — our relay sponsors the Stellar Testnet deployment fee.',
  },
  {
    id: 2 as const,
    step: "02 · Daily allowance & x402",
    title: "Set a cap and let the agent pay per call",
    copy: "Pick a rolling 24-hour USDC limit ($1, $5, or $10). The agent buys allowlisted data via real HTTP 402 payments on Testnet, with every receipt and hash logged live.",
  },
  {
    id: 3 as const,
    step: "03 · Human-in-the-loop",
    title: "Blocked over limit until you approve",
    copy: 'If an item costs more than what is left, your smart account rejects it on-chain (error 3221). Tap "Approve with passkey" to raise the cap and let the agent retry.',
  },
] as const;

export function HomeLanding({
  busy,
  error,
  passkeySupported,
  onCreateWallet,
  onSignIn,
}: HomeLandingProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [manualScene, setManualScene] = useState<0 | 1 | 2 | 3 | null>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    let rafId = 0;
    const update = () => {
      rafId = 0;
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const totalScrollable = Math.max(1, el.offsetHeight - window.innerHeight * 0.85);
      const next = Math.min(1, Math.max(0, -rect.top / totalScrollable));
      setScrollProgress(next);
      setManualScene(null);
    };

    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(update);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    update();
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  // Scroll timeline:
  // All 3 fanned mockup cards ALWAYS stay visible (never hidden/removed).
  // As you scroll down, the side cards subtly breathe inward while the center card
  // transitions smoothly into the Denim blue glass walkthrough scenes (1 -> 2 -> 3).
  const derivedScene: 0 | 1 | 2 | 3 =
    scrollProgress >= 0.72
      ? 3
      : scrollProgress >= 0.48
        ? 2
        : scrollProgress >= 0.24
          ? 1
          : 0;
  const activeScene = manualScene ?? derivedScene;
  const subtleMotion = Math.sin(scrollProgress * Math.PI);

  const sideShiftX = 54 - subtleMotion * 6; // stays fanned out (54% <-> 48%)
  const sideRotate = 6 - subtleMotion * 1.2; // stays slanted (6deg <-> 4.8deg)
  const sideScale = 0.9;
  const sideY = 4 + subtleMotion * 1.5;
  const sideOpacity = 1; // always visible
  const centerScale = 1 + subtleMotion * 0.02;
  const centerY = -subtleMotion * 6;
  const isBlueGlass = activeScene > 0;

  const jumpToChapter = (chapter: 1 | 2 | 3) => {
    setManualScene(chapter);
    const el = document.querySelector(`[data-timeline-chapter="${chapter}"]`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  return (
    <div className="mx-auto max-w-[1240px] px-5 pt-7 pb-16 sm:px-6">
      {/* Top nav */}
      <header className="mb-8 flex items-center justify-between gap-4">
        <div className="font-display flex items-center gap-2.5 text-[20px] font-bold text-[#24367f]">
          <span
            className="relative inline-block h-7 w-7 rounded-[8px_8px_12px_12px] bg-[#24367f]"
            aria-hidden="true"
          >
            <span className="stitch-line absolute top-[7px] right-1 left-1" />
          </span>
          <span>{APP_CONFIG.name}</span>
        </div>

        <div
          className="inline-flex min-h-[40px] items-center gap-2 rounded-full border px-3.5 text-[13px] font-medium"
          style={{
            borderColor: "var(--border)",
            background: "var(--surface)",
            color: "var(--text-muted)",
          }}
        >
          <span className="active-dot" aria-hidden="true" />
          <span>{APP_CONFIG.networkLabel}</span>
        </div>
      </header>

      {/* UNIFIED VARIAL-STYLE HERO + SCROLL TIMELINE */}
      <section
        ref={trackRef}
        className="mb-16 grid grid-cols-1 items-start gap-10 lg:grid-cols-[1fr_1.28fr]"
      >
        {/* Left column: Hero copy followed by interactive vertical timeline chapters */}
        <div className="flex flex-col">
          {/* Opening Hero copy */}
          <div className="flex flex-col justify-center lg:min-h-[72vh]">
            <h1 className="font-display mb-4 text-[38px] leading-[1.06] font-bold tracking-[-0.025em] text-[#121738] lg:text-[52px]">
              {APP_CONFIG.tagline}
            </h1>
            <p
              className="mb-7 max-w-[460px] text-[16px] leading-[1.6]"
              style={{ color: "var(--text-muted)" }}
            >
              Create a passkey smart wallet on Stellar Testnet, set a hard
              24-hour USDC limit, and let your AI agent pay for data per call
              while every over-limit request waits for your passkey approval.
            </p>

            <div className="mb-4 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={busy || !passkeySupported}
                onClick={onCreateWallet}
                className="btn-glass btn-glass-primary"
              >
                {busy ? "Working..." : "Create wallet with passkey"}
              </button>
              <button
                type="button"
                disabled={busy || !passkeySupported}
                onClick={onSignIn}
                className="btn-glass btn-glass-secondary"
              >
                Sign in
              </button>
            </div>

            {!passkeySupported && (
              <p className="mb-3 rounded-[10px] border border-[#be342a]/30 bg-[#fceceb] px-3.5 py-2.5 text-[13px] text-[#be342a]">
                Passkeys are not supported in this browser. Open PocketCap in
                Chrome, Safari, or Edge on a device with biometrics or a
                security key.
              </p>
            )}

            {error && (
              <p
                role="alert"
                className="mb-3 rounded-[10px] border border-[#be342a]/30 bg-[#fceceb] px-3.5 py-2.5 text-[13px] text-[#be342a]"
              >
                {error}
              </p>
            )}

            <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
              {APP_CONFIG.testnetDisclaimer} Scroll down to walk through the flow.
            </p>
          </div>

          {/* Interactive Timeline Chapters */}
          <div className="relative mt-10 flex flex-col gap-8 pl-6 lg:mt-16 lg:gap-32 lg:pb-32">
            {/* Vertical timeline rail */}
            <div
              className="absolute top-3 bottom-6 left-1.5 w-[2px] rounded-full"
              style={{ background: "var(--border)" }}
              aria-hidden="true"
            >
              <div
                className="w-full rounded-full bg-[#24367f] transition-[height] duration-150"
                style={{
                  height: `${Math.min(100, Math.max(8, scrollProgress * 115))}%`,
                }}
              />
            </div>

            {CHAPTERS.map((ch) => {
              const active = activeScene === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  data-timeline-chapter={ch.id}
                  onClick={() => jumpToChapter(ch.id)}
                  className="relative rounded-2xl border p-6 text-left transition-all duration-300"
                  style={{
                    borderColor: active ? "#24367f" : "var(--border)",
                    background: active ? "#ffffff" : "rgba(255,255,255,0.65)",
                    boxShadow: active
                      ? "0 14px 32px rgba(18, 23, 56, 0.08)"
                      : "none",
                    opacity: active || activeScene === 0 ? 1 : 0.58,
                  }}
                >
                  {/* Timeline node dot */}
                  <span
                    className="absolute top-7 -left-[25px] h-3.5 w-3.5 rounded-full border-2 transition-colors duration-300"
                    style={{
                      background: active ? "#f5b32e" : "#ffffff",
                      borderColor: active ? "#24367f" : "var(--border)",
                    }}
                    aria-hidden="true"
                  />
                  <div className="font-display mb-1.5 text-[13px] font-bold text-[#24367f]">
                    {ch.step}
                  </div>
                  <h2 className="font-display mb-2 text-[22px] font-semibold text-[#121738]">
                    {ch.title}
                  </h2>
                  <p
                    className="text-[14px] leading-relaxed"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {ch.copy}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right column: Persistent Sticky 3-Card Triad -> Smoothly transitions into Denim Blue Glass Walkthrough */}
        <div className="flex flex-col items-center lg:sticky lg:top-10">
          <div
            className="triad-stage w-full"
            aria-label="PocketCap interactive UI showcase"
          >
            <div className="triad-aura" aria-hidden="true" />

            {/* Left slanted card: Agent Chat & x402 Receipts */}
            <div
              className="triad-card triad-card-left"
              style={{
                transform: `translateX(${-sideShiftX}%) translateY(${sideY}%) scale(${sideScale}) rotate(${-sideRotate}deg)`,
                opacity: sideOpacity,
                pointerEvents: sideOpacity < 0.2 ? "none" : "auto",
              }}
            >
              <div className="flex items-center justify-between text-[12px]">
                <strong className="text-[#121738]">Agent chat</strong>
                <span style={{ color: "var(--text-muted)" }}>x402 Testnet</span>
              </div>

              <div className="max-w-[88%] self-end rounded-[14px_14px_4px_14px] bg-[#24367f] px-3.5 py-2.5 text-[12px] text-white">
                Buy the weather and market brief.
              </div>

              <div
                className="rounded-2xl border p-3 text-[12px]"
                style={{ borderColor: "var(--border)", background: "#f8f9fc" }}
              >
                <div className="mb-1 flex justify-between font-semibold text-[#121738]">
                  <span>Market brief</span>
                  <span className="tabular-nums">$0.25</span>
                </div>
                <div className="text-[11px] font-medium text-[#0e7a5a]">
                  Price received · Signed · Settled · Delivered
                </div>
              </div>

              <div
                className="rounded-2xl border p-3 text-[12px]"
                style={{ borderColor: "var(--border)", background: "#f8f9fc" }}
              >
                <div className="mb-1 flex justify-between font-semibold text-[#121738]">
                  <span>Weather snapshot</span>
                  <span className="tabular-nums">$0.05</span>
                </div>
                <div className="tabular-nums text-[11px] font-medium text-[#0e7a5a]">
                  Settled · 2a19...90be
                </div>
              </div>

              <div className="mt-auto flex items-center justify-between rounded-xl bg-[#f3f5fa] px-3 py-2.5 text-[12px]">
                <div>
                  <div className="font-semibold text-[#121738]">Lagos · 30°C</div>
                  <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                    Sample data · Paid on-chain
                  </div>
                </div>
                <span className="rounded-full bg-[#e7f5f0] px-2.5 py-0.5 text-[11px] font-semibold text-[#0e7a5a]">
                  Paid
                </span>
              </div>
            </div>

            {/* Center straight foreground card: morphs from crisp white Wallet into Denim Blue Glass Timeline */}
            <div
              className={`triad-card triad-card-center transition-colors duration-500 ${
                isBlueGlass ? "blue-glass-panel" : ""
              }`}
              style={{
                transform: `translateX(0) translateY(${centerY}px) scale(${centerScale}) rotate(0deg)`,
              }}
            >
              {/* Scene 0: Sleek Wallet Balance + Allowance & x402 Rates Screen */}
              <div
                className={`timeline-scene ${activeScene === 0 ? "is-active" : ""}`}
              >
                <div className="flex items-center justify-between text-[12px]">
                  <span className="tabular-nums inline-flex items-center gap-1.5 rounded-full border border-[#d8dceb] bg-[#f3f5fa] px-2.5 py-1 text-[11px] font-semibold text-[#121738]">
                    <span className="active-dot h-1.5 w-1.5" />
                    CA6FXC...IGTB
                  </span>
                  <span className="rounded-full bg-[#e9ecf5] px-2.5 py-1 text-[11px] font-semibold text-[#24367f]">
                    Testnet
                  </span>
                </div>

                <div className="pt-1 text-center">
                  <div className="text-[12px] font-medium text-[#565d7d]">
                    Total USDC balance
                  </div>
                  <div className="font-display tabular-nums mt-0.5 text-[40px] leading-none font-bold tracking-tight text-[#121738]">
                    $19.70
                  </div>
                  <div className="tabular-nums mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-[#e7f5f0] px-2.5 py-0.5 text-[11px] font-semibold text-[#0e7a5a]">
                    <span>$0.70 left in 24h cap</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-full bg-[#24367f] py-2 text-center text-[12px] font-semibold text-white">
                    Send
                  </div>
                  <div className="rounded-full border border-[#d8dceb] bg-[#f3f5fa] py-2 text-center text-[12px] font-semibold text-[#121738]">
                    Receive
                  </div>
                  <div className="rounded-full bg-[#f5b32e] py-2 text-center text-[12px] font-semibold text-[#121738]">
                    Limit
                  </div>
                </div>

                {/* Compact Denim Allowance Strip */}
                <div className="rounded-2xl bg-[#24367f] px-3.5 py-3 text-white">
                  <div className="stitch-line mb-1.5 flex items-baseline justify-between pt-2 text-[11px]">
                    <span className="text-[#e6ebf8]">Daily limit (24h)</span>
                    <strong className="tabular-nums text-[12px] text-[#f5b32e]">
                      $0.30 / $1.00
                    </strong>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/20">
                    <div className="h-full w-[70%] rounded-full bg-white" />
                  </div>
                </div>

                {/* Real x402 API Rates List */}
                <div className="mt-auto space-y-2">
                  <div className="flex items-center justify-between px-0.5 text-[11px] font-semibold text-[#565d7d]">
                    <span>x402 service rates</span>
                    <span>Per call</span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-[#e3e6f2] bg-[#f8f9fc] px-3 py-2 text-[12px]">
                    <div>
                      <div className="font-semibold text-[#121738]">Weather</div>
                      <div className="text-[11px] text-[#0e7a5a]">Under daily cap</div>
                    </div>
                    <strong className="tabular-nums text-[#121738]">$0.05</strong>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-[#e3e6f2] bg-[#f8f9fc] px-3 py-2 text-[12px]">
                    <div>
                      <div className="font-semibold text-[#121738]">Market brief</div>
                      <div className="text-[11px] text-[#0e7a5a]">Under daily cap</div>
                    </div>
                    <strong className="tabular-nums text-[#121738]">$0.25</strong>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-[#f5b32e]/60 bg-[#f5b32e]/10 px-3 py-2 text-[12px]">
                    <div>
                      <div className="font-semibold text-[#121738]">Premium report</div>
                      <div className="text-[11px] text-[#8a5d00]">Passkey approval</div>
                    </div>
                    <strong className="tabular-nums text-[#121738]">$2.00</strong>
                  </div>
                </div>
              </div>

              {/* Scene 1 (Denim Blue Glass): Passkey Sign-Up Walkthrough */}
              <div
                className={`timeline-scene text-white ${activeScene === 1 ? "is-active" : ""}`}
              >
                <div className="tap-cursor tap-signup" aria-hidden="true" />
                <div className="flex items-center justify-between text-[12px]">
                  <strong className="font-display text-[15px] text-white">
                    {APP_CONFIG.name}
                  </strong>
                  <span className="rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold">
                    Step 1 · Sign up
                  </span>
                </div>
                <div className="pt-2">
                  <div className="font-display text-[22px] leading-tight font-bold">
                    Passkey smart wallet
                  </div>
                  <div className="mt-1 text-[12px] text-[#d7dff4]">
                    No seed phrase · Sponsored Testnet deploy
                  </div>
                </div>
                <div className="rounded-full bg-[#f5b32e] py-2.5 text-center text-[13px] font-semibold text-[#121738]">
                  Create wallet with passkey
                </div>
                <div className="rounded-2xl border border-white/20 bg-white/10 p-4 text-center">
                  <div className="text-[13px] font-bold">Device passkey confirmed</div>
                  <div className="mt-1 text-[11px] text-[#d7dff4]">
                    Touch ID / Face ID verified on-chain
                  </div>
                </div>
                <div className="mt-auto flex items-center justify-between rounded-xl border border-[#4fd1a5]/40 bg-[#4fd1a5]/15 px-3.5 py-3 text-[12px]">
                  <div className="flex items-center gap-2">
                    <span className="active-dot" />
                    <div>
                      <div className="font-semibold text-[#4fd1a5]">Wallet active</div>
                      <div className="tabular-nums text-[11px] text-white/90">
                        CA6FXC...IGTB · $0.00 fee
                      </div>
                    </div>
                  </div>
                  <span className="font-semibold text-[#4fd1a5]">Live</span>
                </div>
              </div>

              {/* Scene 2 (Denim Blue Glass): Daily Limit & x402 Payment */}
              <div
                className={`timeline-scene text-white ${activeScene === 2 ? "is-active" : ""}`}
              >
                <div className="tap-cursor tap-pay" aria-hidden="true" />
                <div className="flex items-center justify-between text-[12px]">
                  <strong className="font-display text-[15px] text-white">
                    Daily limit
                  </strong>
                  <span className="tabular-nums rounded-full border border-[#f5b32e]/50 bg-[#f5b32e]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#f5b32e]">
                    $1.00 / 24h
                  </span>
                </div>
                <div className="tabular-nums grid grid-cols-3 gap-2 text-center text-[12px] font-semibold">
                  <div className="rounded-lg border-2 border-[#f5b32e] bg-[#f5b32e]/25 py-2">
                    $1
                  </div>
                  <div className="rounded-lg border border-white/20 bg-white/10 py-2 text-white/85">
                    $5
                  </div>
                  <div className="rounded-lg border border-white/20 bg-white/10 py-2 text-white/85">
                    $10
                  </div>
                </div>
                <div className="rounded-2xl border border-white/20 bg-white/10 p-3.5">
                  <div className="stitch-line mb-1.5 flex justify-between pt-2 text-[11px]">
                    <span className="text-[#e6ebf8]">Agent allowance</span>
                    <strong className="tabular-nums text-[#f5b32e]">$1.00</strong>
                  </div>
                  <div className="font-display tabular-nums text-[22px] font-semibold">
                    $0.75 left
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/20">
                    <div className="h-full w-3/4 rounded-full bg-white" />
                  </div>
                </div>
                <div className="rounded-xl border border-white/20 bg-white/10 p-3 text-[12px]">
                  <div className="mb-1 flex justify-between font-semibold">
                    <span>Market brief</span>
                    <span className="tabular-nums">$0.25</span>
                  </div>
                  <div className="text-[11px] font-medium text-[#4fd1a5]">
                    402 received · Signed · Settled
                  </div>
                </div>
                <div className="mt-auto flex items-center justify-between rounded-xl border border-white/20 bg-white/10 px-3 py-2.5 text-[12px]">
                  <div>
                    <div className="font-semibold">Testnet hash verified</div>
                    <div className="tabular-nums text-[11px] text-[#d7dff4]">
                      8f4a...c21d
                    </div>
                  </div>
                  <span className="rounded-full bg-[#4fd1a5]/20 px-2 py-0.5 text-[11px] font-semibold text-[#4fd1a5]">
                    Paid
                  </span>
                </div>
              </div>

              {/* Scene 3 (Denim Blue Glass): Over-Limit Block + Passkey Approval */}
              <div
                className={`timeline-scene text-white ${activeScene === 3 ? "is-active" : ""}`}
              >
                <div className="tap-cursor tap-approve" aria-hidden="true" />
                <div className="flex items-center justify-between text-[12px]">
                  <strong>Owner approval</strong>
                  <span className="rounded-full bg-[#ff8a7a]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#ff8a7a]">
                    Blocked · 3221
                  </span>
                </div>
                <div className="rounded-xl border-2 border-dashed border-[#f5b32e] bg-[#f5b32e]/15 p-3 text-[12px] font-semibold">
                  Premium report ($2.00) exceeds $0.70 left
                </div>
                <div className="flex flex-col gap-2.5 rounded-2xl border-2 border-[#f5b32e] bg-white/10 p-3.5">
                  <div className="text-[13px] font-bold">
                    Raise daily limit to $3.00?
                  </div>
                  <div className="tabular-nums grid grid-cols-3 gap-1.5 rounded-lg bg-white/10 p-2 text-[11px]">
                    <div>
                      <div className="text-[#d7dff4]">Now</div>
                      <strong>$1.00</strong>
                    </div>
                    <div>
                      <div className="text-[#d7dff4]">Spent</div>
                      <strong>$0.30</strong>
                    </div>
                    <div>
                      <div className="text-[#d7dff4]">New</div>
                      <strong>$3.00</strong>
                    </div>
                  </div>
                  <div className="rounded-full bg-[#f5b32e] py-2.5 text-center text-[12px] font-semibold text-[#121738]">
                    Approve with passkey
                  </div>
                </div>
                <div className="mt-auto flex items-center justify-between rounded-xl border border-[#4fd1a5]/40 bg-[#4fd1a5]/15 px-3 py-2.5 text-[12px]">
                  <div>
                    <div className="font-semibold text-[#4fd1a5]">
                      Limit raised to $3.00
                    </div>
                    <div className="text-[11px] text-white/90">
                      Agent retries &amp; settles $2.00
                    </div>
                  </div>
                  <span className="font-semibold text-[#4fd1a5]">Done</span>
                </div>
              </div>
            </div>

            {/* Right slanted card: Over-Limit Block & Passkey Approval */}
            <div
              className="triad-card triad-card-right"
              style={{
                transform: `translateX(${sideShiftX}%) translateY(${sideY}%) scale(${sideScale}) rotate(${sideRotate}deg)`,
                opacity: sideOpacity,
                pointerEvents: sideOpacity < 0.2 ? "none" : "auto",
              }}
            >
              <div className="flex items-center justify-between text-[12px]">
                <strong className="text-[#121738]">Owner approval</strong>
                <span className="rounded-full bg-[#fceceb] px-2.5 py-0.5 text-[11px] font-semibold text-[#be342a]">
                  Blocked
                </span>
              </div>

              <div className="rounded-2xl border-2 border-dashed border-[#f5b32e] bg-[#f5b32e]/15 p-3 text-[12px] font-semibold text-[#121738]">
                Premium report ($2.00) is $1.30 over your daily cap
              </div>

              <div className="flex flex-col gap-3 rounded-2xl border-2 border-[#f5b32e] bg-white p-3.5">
                <div>
                  <div className="text-[13px] font-bold text-[#121738]">
                    Limit increase requested
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#565d7d]">
                    Smart account refused payment on-chain (error 3221).
                  </div>
                </div>
                <div className="tabular-nums grid grid-cols-3 gap-1.5 rounded-lg bg-[#f3f5fa] p-2 text-[11px]">
                  <div>
                    <div className="text-[#565d7d]">Current</div>
                    <strong className="text-[#121738]">$1.00</strong>
                  </div>
                  <div>
                    <div className="text-[#565d7d]">Spent</div>
                    <strong className="text-[#121738]">$0.30</strong>
                  </div>
                  <div>
                    <div className="text-[#565d7d]">New</div>
                    <strong className="text-[#121738]">$3.00</strong>
                  </div>
                </div>
                <div className="rounded-full bg-[#f5b32e] py-2.5 text-center text-[12px] font-semibold text-[#121738]">
                  Approve with passkey
                </div>
              </div>

              <div className="mt-auto flex items-center justify-between rounded-xl bg-[#f3f5fa] px-3 py-2.5 text-[12px]">
                <div>
                  <div className="font-semibold text-[#121738]">No fake hash</div>
                  <div className="text-[11px] text-[#565d7d]">
                    Refused at simulation
                  </div>
                </div>
                <span className="rounded-full bg-[#fceceb] px-2.5 py-0.5 text-[11px] font-semibold text-[#be342a]">
                  3221
                </span>
              </div>
            </div>
          </div>

          {/* Interactive Timeline Pills below stage */}
          <div
            className="mt-3 flex items-center gap-2"
            role="tablist"
            aria-label="Preview timeline"
          >
            {([0, 1, 2, 3] as const).map((n) => (
              <button
                key={n}
                type="button"
                aria-label={n === 0 ? "Overview" : `Step ${n}`}
                onClick={() =>
                  n === 0
                    ? (setManualScene(0), window.scrollTo({ top: 0, behavior: "smooth" }))
                    : jumpToChapter(n)
                }
                className="h-1.5 rounded-full transition-all duration-200"
                style={{
                  width: activeScene === n ? 36 : 18,
                  background: activeScene === n ? "#24367f" : "var(--border)",
                }}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Built for anyone letting an agent spend + Closing Denim Blue Glass CTA */}
      <section className="border-t pt-14" style={{ borderColor: "var(--border)" }}>
        <div className="mb-6 max-w-[560px]">
          <h2 className="font-display mb-2 text-[30px] leading-tight font-bold text-[#121738]">
            Built for anyone letting an agent spend
          </h2>
          <p className="text-[15px]" style={{ color: "var(--text-muted)" }}>
            Keep full ownership in your passkey while your agent pays for APIs
            inside a hard on-chain allowance.
          </p>
        </div>

        <div className="mb-9 grid grid-cols-1 gap-4 md:grid-cols-3">
          {[
            {
              title: "AI agent builders",
              desc: "Give your agent a dedicated USDC budget for x402 API calls without ever handing over your main wallet key.",
            },
            {
              title: "Teams testing autonomous flows",
              desc: "Enforce rolling 24-hour caps and 7-day key expiries directly on Stellar smart accounts — revoke in one click.",
            },
            {
              title: "Everyday owners",
              desc: "Let routine micro-purchases run automatically while bigger requests pause for a clear passkey approval.",
            },
          ].map((card) => (
            <div
              key={card.title}
              className="rounded-2xl border p-5"
              style={{ borderColor: "var(--border)", background: "var(--surface)" }}
            >
              <h3 className="font-display mb-1.5 text-[17px] font-semibold text-[#121738]">
                {card.title}
              </h3>
              <p className="text-[14px]" style={{ color: "var(--text-muted)" }}>
                {card.desc}
              </p>
            </div>
          ))}
        </div>

        <div className="blue-glass-panel flex flex-wrap items-center justify-between gap-5 rounded-[20px] p-7">
          <div>
            <h3 className="font-display mb-1 text-[24px] font-bold text-white">
              Try {APP_CONFIG.name} on {APP_CONFIG.networkLabel}
            </h3>
            <p className="text-[14px] text-[#d7dff4]">
              Create a passkey smart wallet, claim free test USDC, and test a
              real x402 payment in under a minute.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy || !passkeySupported}
              onClick={onCreateWallet}
              className="btn-glass btn-glass-gold"
            >
              Create wallet with passkey
            </button>
            <button
              type="button"
              disabled={busy || !passkeySupported}
              onClick={onSignIn}
              className="btn-glass border-white/30 bg-white/15 text-white hover:bg-white/25"
            >
              Sign in
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
