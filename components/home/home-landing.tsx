"use client";

import { useEffect, useState } from "react";
import { APP_CONFIG } from "@/lib/config";
import { PixelDissolve } from "@/components/ui/pixel-dissolve";
import { ProductDemoShowcase } from "@/components/home/product-demo-showcase";
import { FaqSection } from "@/components/home/faq-section";

interface HomeLandingProps {
  busy: boolean;
  error: string | null;
  passkeySupported: boolean;
  onCreateWallet: () => void;
  onSignIn: () => void;
  onRetry?: () => void;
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
  onRetry,
}: HomeLandingProps) {
  const [scene, setScene] = useState<1 | 2 | 3>(1);

  useEffect(() => {
    const chapters = document.querySelectorAll<HTMLElement>("[data-home-chapter]");
    const chapterObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const num = Number((entry.target as HTMLElement).dataset.homeChapter);
            if (num === 1 || num === 2 || num === 3) {
              setScene(num);
            }
          }
        }
      },
      { rootMargin: "-50% 0px -50% 0px", threshold: 0 },
    );
    chapters.forEach((el) => chapterObserver.observe(el));

    const reveals = document.querySelectorAll<HTMLElement>("[data-reveal]");
    const revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
          }
        }
      },
      { threshold: 0.15 },
    );
    reveals.forEach((el) => revealObserver.observe(el));

    return () => {
      chapterObserver.disconnect();
      revealObserver.disconnect();
    };
  }, []);

  const scrollToChapter = (id: 1 | 2 | 3) => {
    setScene(id);
    const el = document.querySelector<HTMLElement>(`[data-home-chapter="${id}"]`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  return (
    <div className="mx-auto max-w-[1240px] px-5 pt-7 pb-16 sm:px-6">
      {/* Top nav */}
      <header className="mb-7 flex items-center justify-between gap-2 sm:mb-9 sm:gap-4">
        <div className="font-display flex items-center gap-2 text-[18px] font-bold text-[#24367f] sm:gap-2.5 sm:text-[20px]">
          <span
            className="relative inline-block h-7 w-7 shrink-0 rounded-[8px_8px_12px_12px] bg-[#24367f]"
            aria-hidden="true"
          >
            <span className="stitch-line absolute top-[7px] right-1 left-1" />
          </span>
          <span>{APP_CONFIG.name}</span>
        </div>

        <div
          className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium sm:min-h-[40px] sm:gap-2 sm:px-3.5 sm:text-[13px]"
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

      {/* 1. OPENING HERO: Exact wallet-screen-mock.html 3 fanned mockups */}
      <section className="mb-12 grid grid-cols-1 items-center gap-8 sm:mb-14 lg:min-h-[550px] lg:grid-cols-[1fr_1.3fr] lg:gap-9">
        <div className="relative z-20">
          <h1 className="font-display mb-3.5 text-[34px] leading-[1.06] font-bold tracking-[-0.025em] text-[#121738] sm:mb-4 sm:text-[42px] lg:text-[52px]">
            {APP_CONFIG.tagline}
          </h1>
          <p
            className="mb-6 max-w-[460px] text-[15px] leading-[1.58] sm:mb-7 sm:text-[16px]"
            style={{ color: "var(--text-muted)" }}
          >
            Create a passkey smart wallet on Stellar Testnet, set a hard 24-hour
            USDC limit, and let your AI agent pay for data per call while every
            over-limit request waits for your passkey approval.
          </p>

          <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:gap-3">
            <button
              type="button"
              disabled={busy || !passkeySupported}
              onClick={onCreateWallet}
              className="btn-glass btn-glass-primary w-full sm:w-auto"
            >
              {busy ? "Working..." : "Create wallet with passkey"}
            </button>
            <button
              type="button"
              disabled={busy || !passkeySupported}
              onClick={onSignIn}
              className="btn-glass btn-glass-secondary w-full sm:w-auto"
            >
              Sign in
            </button>
          </div>

          {!passkeySupported && (
            <p className="mb-3 rounded-[10px] border border-[#be342a]/30 bg-[#fceceb] px-3.5 py-2.5 text-[13px] text-[#be342a]">
              Passkeys are not supported in this browser. Open PocketCap in Chrome,
              Safari, or Edge on a device with biometrics or a security key.
            </p>
          )}

          {error && (
            <div
              role="alert"
              className="mb-3 flex flex-wrap items-center justify-between gap-2.5 rounded-[10px] border border-[#be342a]/30 bg-[#fceceb] px-3.5 py-2.5 text-[13px] text-[#be342a]"
            >
              <span className="flex-1">{error}</span>
              {onRetry && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onRetry}
                  className="btn-chip min-h-[32px] shrink-0 border-[#be342a]/35 bg-white px-3 text-[12px] font-semibold text-[#be342a]"
                >
                  Try again
                </button>
              )}
            </div>
          )}

          <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>
            {APP_CONFIG.testnetDisclaimer} Scroll down to see how it works.
          </p>
        </div>

        {/* 3 Fanned PocketCap UI Mockups (1 straight center, 2 slanted flanks with soft blue aura behind) */}
        <div className="relative w-full overflow-visible">
          <div className="hero-triad-glow" aria-hidden="true" />
          <div className="relative z-10 w-full">
            <PixelDissolve immediate cols={12} rows={12} tone="light" className="w-full rounded-[26px]">
            <div
              className="triad-stage"
              aria-label="PocketCap UI preview: Agent chat, Wallet pocket, and Owner approval"
            >
          {/* Left slanted mockup: Real AgentChat (components/agent/agent-chat.tsx) */}
          <div className="triad-card triad-card-left">
            <div className="flex items-center justify-between text-[12px]" style={{ color: "var(--text-muted)" }}>
              <strong className="font-display text-[14px] text-[#121738]">Agent</strong>
              <span>x402 Testnet</span>
            </div>
            <div className="max-w-[88%] self-end rounded-xl bg-[#24367f] px-3 py-2 text-[12px] text-white">
              Buy the Live SDEX Brief ($0.25).
            </div>
            <div className="rounded-xl border p-2.5 text-[12px]" style={{ borderColor: "var(--border)" }}>
              <div className="mb-1 flex justify-between font-semibold text-[#121738]">
                <span>Live SDEX Brief</span>
                <span className="tabular-nums">$0.25</span>
              </div>
              <div className="text-[11px] font-medium text-[#0e7a5a]">
                Price received · Signed · Settled · Data delivered
              </div>
              <div className="tabular-nums mt-1 text-[11px] text-[#24367f] underline">
                bceff2...cd7a
              </div>
            </div>
            <div className="rounded-xl border p-2.5 text-[12px]" style={{ borderColor: "var(--border)" }}>
              <div className="mb-1 flex justify-between font-semibold text-[#121738]">
                <span>Stellar Network Pulse</span>
                <span className="tabular-nums">$0.05</span>
              </div>
              <div className="text-[11px] font-medium text-[#0e7a5a]">
                Price received · Signed · Settled · Data delivered
              </div>
            </div>
            <div className="mt-auto flex flex-wrap gap-1.5">
              <span className="rounded-full border border-[#d8dceb] bg-[#f3f5fa] px-2.5 py-1 text-[11px] font-medium text-[#121738]">
                Stellar Pulse $0.05
              </span>
              <span className="rounded-full border border-[#d8dceb] bg-[#f3f5fa] px-2.5 py-1 text-[11px] font-medium text-[#121738]">
                SDEX Brief $0.25
              </span>
              <span className="rounded-full border border-[#d8dceb] bg-[#f3f5fa] px-2.5 py-1 text-[11px] font-medium text-[#121738]">
                Wallet Audit $2.00
              </span>
            </div>
          </div>

          {/* Center straight foreground mockup: Real PocketCapWorkspace + PocketCard */}
          <div className="triad-card triad-card-center">
            <div className="flex items-center justify-between text-[12px]">
              <strong className="font-display text-[14px] text-[#24367f]">
                {APP_CONFIG.name}
              </strong>
              <span className="tabular-nums inline-flex items-center gap-1.5 rounded-full border border-[#d8dceb] bg-[#f3f5fa] px-2 py-1 text-[11px] font-semibold text-[#121738]">
                <span className="active-dot h-1.5 w-1.5" />
                CA6FXC...IGTB
              </span>
            </div>

            <div>
              <div className="text-[12px] text-[#565d7d]">Wallet balance</div>
              <div className="font-display tabular-nums text-[32px] leading-tight font-semibold text-[#121738]">
                $19.70
                <span className="ml-1 text-[13px] font-medium text-[#565d7d]">
                  USDC
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <div className="flex items-center justify-center rounded-full bg-[#24367f] px-1 py-1.5 text-center text-[10px] font-semibold whitespace-nowrap text-white sm:text-[11px]">
                Send
              </div>
              <div className="flex items-center justify-center rounded-full border border-[#d8dceb] bg-[#f3f5fa] px-1 py-1.5 text-center text-[10px] font-semibold whitespace-nowrap text-[#121738] sm:text-[11px]">
                Receive
              </div>
              <div className="flex items-center justify-center rounded-full border border-[#d8dceb] bg-[#f3f5fa] px-1 py-1.5 text-center text-[10px] font-semibold whitespace-nowrap text-[#121738] sm:text-[11px]">
                Get test USDC
              </div>
            </div>

            <div className="pocket-shell rounded-[14px_14px_26px_26px] px-3.5 pt-3.5 pb-4">
              <div className="stitch-line relative z-10 mb-2 flex items-baseline justify-between pt-2.5 text-[11px]">
                <span className="text-[#e6ebf8]">Daily limit (in the last 24 hours)</span>
                <strong className="tabular-nums text-[12px] text-[#f5b32e]">
                  $1.00
                </strong>
              </div>
              <div className="font-display tabular-nums relative z-10 text-[22px] font-semibold text-white">
                $0.70 left
              </div>
              <div className="tabular-nums relative z-10 mt-0.5 mb-2.5 text-[11px] text-[#d7dff4]">
                $0.30 spent · Expires in 7 days
              </div>
              <div className="relative z-10 h-1.5 overflow-hidden rounded-full bg-white/20">
                <div className="h-full w-[70%] rounded-full bg-white" />
              </div>
            </div>

            <div className="flex items-center justify-between border-b border-[#d8dceb] py-1.5 text-[12px]">
              <div>
                <div className="font-semibold text-[#121738]">Live SDEX Brief</div>
                <div className="text-[11px] text-[#565d7d]">Agent · 2m ago</div>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="rounded-full bg-[#e7f5f0] px-2 py-0.5 text-[10px] font-semibold text-[#0e7a5a]">
                  Paid
                </span>
                <strong className="tabular-nums text-[#121738]">-$0.25</strong>
              </div>
            </div>
            <div className="flex items-center justify-between py-1 text-[11px] text-[#565d7d]">
              <span>Example preview</span>
              <span>Testnet only</span>
            </div>
          </div>

          {/* Right slanted mockup: Real PocketCard overflow + AgentChat approval card */}
          <div className="triad-card triad-card-right">
            <div className="flex items-center justify-between text-[12px]">
              <strong className="font-display text-[14px] text-[#121738]">Agent</strong>
              <span className="rounded-full bg-[#fceceb] px-2 py-0.5 text-[11px] font-semibold text-[#be342a]">
                Blocked
              </span>
            </div>

            <div className="rounded-xl border-2 border-dashed border-[#f5b32e] bg-[#f5b32e]/15 p-2.5 text-[11px] font-semibold text-[#121738]">
              Wallet Audit ($2.00) needs $1.30 more above your daily cap
            </div>

            <div className="flex flex-col gap-2.5 rounded-[14px] border-2 border-[#f5b32e] bg-white p-3">
              <div>
                <div className="text-[13px] font-bold text-[#121738]">
                  Limit increase requested
                </div>
                <div className="text-[11px] text-[#565d7d]">
                  Payment blocked by smart account (error 3221).
                </div>
              </div>
              <div className="tabular-nums grid grid-cols-3 gap-1.5 rounded-lg bg-[#f3f5fa] p-2 text-[11px]">
                <div>
                  <div className="text-[#565d7d]">Current</div>
                  <strong className="text-[#121738]">$1.00</strong>
                </div>
                <div>
                  <div className="text-[#565d7d]">Spent (24h)</div>
                  <strong className="text-[#121738]">$0.30</strong>
                </div>
                <div>
                  <div className="text-[#565d7d]">New limit</div>
                  <strong className="text-[#121738]">$3.00</strong>
                </div>
              </div>
              <div className="flex gap-1.5">
                <div className="flex-1 rounded-full bg-[#f5b32e] py-2 text-center text-[11px] font-semibold text-[#121738]">
                  Approve with passkey
                </div>
                <div className="rounded-full border border-[#d8dceb] bg-[#f3f5fa] px-3 py-2 text-center text-[11px] font-semibold text-[#121738]">
                  Decline
                </div>
              </div>
            </div>

            <div className="mt-auto rounded-xl border border-[#be342a]/30 bg-[#fceceb] px-2.5 py-2 text-[11px] text-[#be342a]">
              <div className="font-semibold">Blocked · $2.00</div>
              <div>Testnet example · Only your passkey can raise the cap.</div>
            </div>
          </div>
            </div>
            </PixelDissolve>
          </div>
        </div>
      </section>

      {/* Auto-playing Interactive Product Demo Showcase */}
      <ProductDemoShowcase />

      {/* 2. SCROLL-DRIVEN INTERACTIVE SHOWCASE (Sticky scrollytelling: left steps scroll, right UI stays pinned) */}
      <section
        id="how-it-works"
        className="mb-16 grid grid-cols-1 items-start gap-10 border-t pt-16 md:grid-cols-[1fr_1.15fr]"
        style={{ borderColor: "var(--border)" }}
      >
        {/* Left column: 01, 02, 03 steps (~90vh each on desktop so total section is ~270–300vh) */}
        <div className="flex flex-col">
          {CHAPTERS.map((item) => {
            const active = scene === item.id;
            return (
              <div
                key={item.id}
                data-home-chapter={item.id}
                className="flex flex-col justify-center py-6 md:min-h-screen md:py-0"
              >
                <button
                  type="button"
                  onClick={() => scrollToChapter(item.id)}
                  className={`w-full rounded-2xl border p-6 text-left transition-all duration-400 ease-out ${
                    active
                      ? "md:scale-100 md:opacity-100"
                      : "md:scale-[0.98] md:opacity-35"
                  }`}
                  style={{
                    borderColor: active ? "#24367f" : "var(--border)",
                    background: active ? "#ffffff" : "rgba(255,255,255,0.72)",
                    boxShadow: active
                      ? "0 14px 32px rgba(18, 23, 56, 0.09)"
                      : "none",
                  }}
                >
                  <div className="font-display mb-1.5 text-[13px] font-bold text-[#24367f]">
                    {item.step}
                  </div>
                  <h2 className="font-display mb-2 text-[22px] font-semibold text-[#121738]">
                    {item.title}
                  </h2>
                  <p
                    className="text-[14px] leading-relaxed"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {item.copy}
                  </p>
                </button>

                {/* Mobile/tablet (<768px): show each step's matching UI directly underneath it */}
                <div className="mt-5 flex justify-center md:hidden">
                  <WalkthroughPhoneCard scene={item.id} />
                </div>
              </div>
            );
          })}
        </div>

        {/* Right column (desktop >= 768px): full-height track with position: sticky UI card centered in viewport */}
        <div className="hidden md:block md:self-stretch">
          <div className="flex flex-col items-center md:sticky md:top-[max(80px,calc(50vh-276px))]">
            <PixelDissolve
              triggerKey={scene}
              cols={10}
              rows={14}
              tone="light"
              className="rounded-[24px]"
            >
              <WalkthroughPhoneCard scene={scene} />
            </PixelDissolve>

            <div className="mt-4 flex gap-2" role="tablist" aria-label="Walkthrough scenes">
              {([1, 2, 3] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={`Scene ${n}`}
                  onClick={() => scrollToChapter(n)}
                  className="h-1.5 rounded-full transition-all duration-300"
                  style={{
                    width: scene === n ? 40 : 24,
                    background: scene === n ? "#24367f" : "var(--border)",
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 3. WHO IT'S FOR + CLOSING CTA */}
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

        <div className="mb-10 grid grid-cols-1 gap-4 md:grid-cols-3">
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
          ].map((card, i) => (
            <div
              key={card.title}
              data-reveal
              className="reveal-up hover-lift rounded-2xl border p-5"
              style={{
                borderColor: "var(--border)",
                background: "var(--surface)",
                transitionDelay: `${i * 80}ms`,
              }}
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

        {/* Frequently Asked Questions (two-column sticky accordion) */}
        <FaqSection />

        <PixelDissolve cols={16} rows={6} tone="denim" className="rounded-[20px]">
        <div
          data-reveal
          className="reveal-up blue-glass-panel flex flex-col justify-between gap-5 rounded-[20px] p-5 sm:flex-row sm:flex-wrap sm:items-center sm:p-7"
        >
          <div>
            <h3 className="font-display mb-1 text-[22px] font-bold text-white sm:text-[24px]">
              Try {APP_CONFIG.name} on {APP_CONFIG.networkLabel}
            </h3>
            <p className="text-[14px] text-[#d7dff4]">
              Create a passkey smart wallet, claim free test USDC, and test a
              real x402 payment in under a minute.
            </p>
          </div>
          <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap sm:gap-3">
            <button
              type="button"
              disabled={busy || !passkeySupported}
              onClick={onCreateWallet}
              className="btn-glass btn-glass-gold w-full sm:w-auto"
            >
              Create wallet with passkey
            </button>
            <button
              type="button"
              disabled={busy || !passkeySupported}
              onClick={onSignIn}
              className="btn-glass w-full border-white/30 bg-white/15 text-white hover:bg-white/25 sm:w-auto"
            >
              Sign in
            </button>
          </div>
        </div>
        </PixelDissolve>
      </section>
    </div>
  );
}

/** Miniature real-app screen displaying the active walkthrough scene (1, 2, or 3) using exact app colors and labels. */
function WalkthroughPhoneCard({ scene }: { scene: 1 | 2 | 3 }) {
  return (
    <div
      className="relative h-[515px] w-[296px] overflow-hidden rounded-[24px] border bg-white shadow-[0_20px_48px_rgba(18,23,56,0.12)]"
      style={{ borderColor: "var(--border)" }}
    >
      {/* Scene 1: Real welcome / passkey sign-up -> real wallet header */}
      <div className={`timeline-scene text-[#121738] ${scene === 1 ? "is-active" : ""}`}>
        <div className="tap-cursor tap-signup" aria-hidden="true" />
        <div className="flex items-center justify-between text-[12px]">
          <strong className="font-display text-[14px] text-[#24367f]">
            {APP_CONFIG.name}
          </strong>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d8dceb] bg-[#f3f5fa] px-2 py-0.5 text-[11px] font-medium text-[#565d7d]">
            <span className="active-dot h-1.5 w-1.5" />
            {APP_CONFIG.networkLabel}
          </span>
        </div>
        <div className="pt-1">
          <div className="font-display text-[19px] leading-tight font-bold text-[#121738]">
            {APP_CONFIG.tagline}
          </div>
          <div className="mt-1 text-[11px] text-[#565d7d]">
            {APP_CONFIG.testnetDisclaimer}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <div className="rounded-full bg-[#24367f] py-2.5 text-center text-[12px] font-semibold text-white">
            Create wallet with passkey
          </div>
          <div className="rounded-full border border-[#d8dceb] bg-[#f3f5fa] py-2 text-center text-[12px] font-semibold text-[#121738]">
            Sign in
          </div>
        </div>
        <div className="mt-auto rounded-[14px] border border-[#d8dceb] bg-[#f3f5fa] p-3 text-[12px]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-[#565d7d]">Wallet balance</span>
            <span className="tabular-nums inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#121738]">
              <span className="active-dot h-1.5 w-1.5" />
              CA6FXC...IGTB
            </span>
          </div>
          <div className="font-display tabular-nums mt-1 text-[24px] font-semibold text-[#121738]">
            $0.00 <span className="text-[12px] font-medium text-[#565d7d]">USDC</span>
          </div>
          <div className="mt-1 text-[11px] text-[#565d7d]">
            Example preview · Tap Get test USDC to fund
          </div>
        </div>
      </div>

      {/* Scene 2: Real AgentLimitSheet presets + PocketCard + AgentChat receipt */}
      <div className={`timeline-scene text-[#121738] ${scene === 2 ? "is-active" : ""}`}>
        <div className="tap-cursor tap-pay" aria-hidden="true" />
        <div className="flex items-center justify-between text-[12px]">
          <strong className="font-display text-[14px] text-[#121738]">
            Agent daily limit
          </strong>
          <span className="text-[11px] text-[#565d7d]">x402 Testnet</span>
        </div>
        <div className="tabular-nums grid grid-cols-3 gap-2 text-center text-[12px] font-semibold">
          <div className="rounded-[10px] border border-[#f5b32e] bg-[#f5b32e]/20 py-2 text-[#121738]">
            $1
          </div>
          <div className="rounded-[10px] border border-[#d8dceb] bg-[#f3f5fa] py-2 text-[#565d7d]">
            $5
          </div>
          <div className="rounded-[10px] border border-[#d8dceb] bg-[#f3f5fa] py-2 text-[#565d7d]">
            $10
          </div>
        </div>
        <div className="pocket-shell rounded-[14px_14px_26px_26px] p-3.5">
          <div className="stitch-line relative z-10 mb-1.5 flex justify-between pt-2 text-[11px]">
            <span className="text-[#e6ebf8]">Daily limit (in the last 24 hours)</span>
            <strong className="tabular-nums text-[#f5b32e]">$1.00</strong>
          </div>
          <div className="font-display tabular-nums relative z-10 text-[20px] font-semibold text-white">
            $0.75 left
          </div>
          <div className="relative z-10 mt-2 h-1.5 overflow-hidden rounded-full bg-white/20">
            <div className="h-full w-3/4 rounded-full bg-white" />
          </div>
        </div>
        <div className="rounded-xl border border-[#d8dceb] bg-white p-2.5 text-[12px]">
          <div className="mb-1 flex justify-between font-semibold text-[#121738]">
            <span>Market brief</span>
            <span className="tabular-nums">$0.25</span>
          </div>
          <div className="text-[11px] font-medium text-[#0e7a5a]">
            Price received · Signed · Settled · Data delivered
          </div>
        </div>
        <div className="mt-auto flex items-center justify-between border-t border-[#d8dceb] pt-2.5 text-[11px]">
          <span className="text-[#565d7d]">Example Testnet receipt</span>
          <span className="rounded-full bg-[#e7f5f0] px-2 py-0.5 font-semibold text-[#0e7a5a]">
            Paid
          </span>
        </div>
      </div>

      {/* Scene 3: Real PocketCard overflow + AgentChat Limit increase requested card */}
      <div className={`timeline-scene text-[#121738] ${scene === 3 ? "is-active" : ""}`}>
        <div className="tap-cursor tap-approve" aria-hidden="true" />
        <div className="flex items-center justify-between text-[12px]">
          <strong className="font-display text-[14px] text-[#121738]">Agent</strong>
          <span className="rounded-full bg-[#fceceb] px-2 py-0.5 text-[11px] font-semibold text-[#be342a]">
            Blocked
          </span>
        </div>
        <div className="rounded-xl border-2 border-dashed border-[#f5b32e] bg-[#f5b32e]/15 p-2.5 text-[11px] font-semibold text-[#121738]">
          Premium report ($2.00) needs $1.30 more above your daily cap
        </div>
        <div className="flex flex-col gap-2.5 rounded-[14px] border-2 border-[#f5b32e] bg-white p-3">
          <div className="text-[13px] font-bold text-[#121738]">
            Limit increase requested
          </div>
          <div className="tabular-nums grid grid-cols-3 gap-1.5 rounded-lg bg-[#f3f5fa] p-2 text-[11px]">
            <div>
              <div className="text-[#565d7d]">Current</div>
              <strong className="text-[#121738]">$1.00</strong>
            </div>
            <div>
              <div className="text-[#565d7d]">Spent (24h)</div>
              <strong className="text-[#121738]">$0.30</strong>
            </div>
            <div>
              <div className="text-[#565d7d]">New limit</div>
              <strong className="text-[#121738]">$3.00</strong>
            </div>
          </div>
          <div className="flex gap-1.5">
            <div className="flex-1 rounded-full bg-[#f5b32e] py-2 text-center text-[11px] font-semibold text-[#121738]">
              Approve with passkey
            </div>
            <div className="rounded-full border border-[#d8dceb] bg-[#f3f5fa] px-3 py-2 text-center text-[11px] font-semibold text-[#121738]">
              Decline
            </div>
          </div>
        </div>
        <div className="mt-auto flex items-center justify-between rounded-xl bg-[#e7f5f0] px-3 py-2.5 text-[12px] text-[#0e7a5a]">
          <div>
            <div className="font-semibold">Limit raised to $3.00</div>
            <div className="text-[11px]">Example preview · Testnet only</div>
          </div>
          <span className="font-semibold">Paid</span>
        </div>
      </div>
    </div>
  );
}
