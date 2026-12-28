"use client";

import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { APP_CONFIG } from "@/lib/config";
import { PixelDissolve } from "@/components/ui/pixel-dissolve";
import { ProductDemoShowcase } from "@/components/home/product-demo-showcase";

interface HomeLandingProps {
  busy: boolean;
  error: string | null;
  passkeySupported: boolean;
  onCreateWallet: () => void;
  onSignIn: () => void;
}

const SAFETY_FAQS = [
  {
    q: "Can the AI agent ever take over my wallet or change its own limit?",
    a: "No. Your passkey owns the Default rule, while the agent's Ed25519 key is restricted strictly to the USDC token contract with a spending-limit policy. It cannot call admin functions, send other assets, or approve spenders (blocked on-chain with error 3223).",
  },
  {
    q: "What happens when I click Revoke?",
    a: "Revoking removes the entire agent rule on-chain in one passkey signature — the spending-limit policy is never detached while leaving the agent key active. Any future agent payment fails immediately.",
  },
  {
    q: "How does the 24-hour daily limit reset?",
    a: "It uses a rolling 24-hour window (~17,280 Stellar ledgers), not a midnight reset. PocketCap reads your on-chain policy history and counts only transfers inside the active rolling window.",
  },
] as const;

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
  const [scene, setScene] = useState<1 | 2 | 3>(1);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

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
      <header className="mb-9 flex items-center justify-between gap-4">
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

      {/* 1. OPENING HERO: Exact wallet-screen-mock.html 3 fanned mockups */}
      <section className="mb-14 grid min-h-[550px] grid-cols-1 items-center gap-9 lg:grid-cols-[1fr_1.3fr]">
        <div className="relative z-20">
          <h1 className="font-display mb-4 text-[38px] leading-[1.06] font-bold tracking-[-0.025em] text-[#121738] lg:text-[52px]">
            {APP_CONFIG.tagline}
          </h1>
          <p
            className="mb-7 max-w-[460px] text-[16px] leading-[1.58]"
            style={{ color: "var(--text-muted)" }}
          >
            Create a passkey smart wallet on Stellar Testnet, set a hard 24-hour
            USDC limit, and let your AI agent pay for data per call while every
            over-limit request waits for your passkey approval.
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
              Passkeys are not supported in this browser. Open PocketCap in Chrome,
              Safari, or Edge on a device with biometrics or a security key.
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
            {APP_CONFIG.testnetDisclaimer} Scroll down to see how it works.
          </p>
        </div>

        {/* 3 Fanned PocketCap UI Mockups (1 straight center, 2 slanted flanks with pixel dissolve reveal) */}
        <PixelDissolve immediate cols={12} rows={12} tone="light" className="w-full rounded-[26px]">
        <div
          className="triad-stage"
          aria-label="PocketCap UI preview: Agent chat, Wallet pocket, and Owner approval"
        >
          {/* Left slanted mockup: Agent Chat + x402 Receipts */}
          <div className="triad-card triad-card-left">
            <div className="flex items-center justify-between text-[12px]" style={{ color: "var(--text-muted)" }}>
              <strong className="text-[13px] text-[#121738]">Agent chat</strong>
              <span>x402 Testnet</span>
            </div>
            <div className="max-w-[88%] self-end rounded-[12px_12px_4px_12px] bg-[#24367f] px-3 py-2 text-[12px] text-white">
              Buy the weather and market brief.
            </div>
            <div className="rounded-xl border p-2.5 text-[12px]" style={{ borderColor: "var(--border)" }}>
              <div className="mb-1 flex justify-between font-semibold text-[#121738]">
                <span>Market brief</span>
                <span className="tabular-nums">$0.25</span>
              </div>
              <div className="text-[11px] font-medium text-[#0e7a5a]">
                Price received · Signed · Settled · Data delivered
              </div>
            </div>
            <div className="rounded-xl border p-2.5 text-[12px]" style={{ borderColor: "var(--border)" }}>
              <div className="mb-1 flex justify-between font-semibold text-[#121738]">
                <span>Weather snapshot</span>
                <span className="tabular-nums">$0.05</span>
              </div>
              <div className="tabular-nums text-[11px] font-medium text-[#0e7a5a]">
                Settled · 2a19...90be
              </div>
            </div>
            <div className="mt-auto flex items-center justify-between rounded-[10px] bg-[#f3f5fa] px-2.5 py-2 text-[12px]">
              <div>
                <div className="font-semibold text-[#121738]">Lagos · 30°C</div>
                <div className="text-[11px] text-[#565d7d]">
                  Sample data · Paid on-chain
                </div>
              </div>
              <span className="rounded-full bg-[#e7f5f0] px-2 py-0.5 text-[11px] font-semibold text-[#0e7a5a]">
                Paid
              </span>
            </div>
          </div>

          {/* Center straight foreground mockup: Wallet + The Pocket */}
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
              <div className="font-display tabular-nums text-[32px] leading-tight font-bold text-[#121738]">
                $19.70
                <span className="ml-1 text-[13px] font-medium text-[#565d7d]">
                  USDC
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-full bg-[#24367f] py-2 text-center text-[12px] font-semibold text-white">
                Send
              </div>
              <div className="rounded-full border border-[#d8dceb] bg-[#f3f5fa] py-2 text-center text-[12px] font-semibold text-[#121738]">
                Receive
              </div>
            </div>

            <div className="pocket-shell rounded-[14px_14px_26px_26px] px-3.5 pt-3.5 pb-4">
              <div className="stitch-line relative z-10 mb-2 flex items-baseline justify-between pt-2.5 text-[11px]">
                <span className="text-[#e6ebf8]">Daily limit (24h)</span>
                <strong className="tabular-nums text-[13px] text-[#f5b32e]">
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

            <div className="flex items-center justify-between rounded-[10px] bg-[#f3f5fa] px-2.5 py-2 text-[12px]">
              <div>
                <div className="font-semibold text-[#121738]">Market brief</div>
                <div className="text-[11px] text-[#565d7d]">Agent · 2m ago</div>
              </div>
              <strong className="tabular-nums text-[#121738]">-$0.25</strong>
            </div>
            <div className="flex items-center justify-between rounded-[10px] bg-[#f3f5fa] px-2.5 py-2 text-[12px]">
              <div>
                <div className="font-semibold text-[#121738]">Weather snapshot</div>
                <div className="text-[11px] text-[#565d7d]">Agent · 6m ago</div>
              </div>
              <strong className="tabular-nums text-[#121738]">-$0.05</strong>
            </div>
          </div>

          {/* Right slanted mockup: Blocked + Passkey Approval */}
          <div className="triad-card triad-card-right">
            <div className="flex items-center justify-between text-[12px]">
              <strong className="text-[13px] text-[#121738]">Owner approval</strong>
              <span className="rounded-full bg-[#fceceb] px-2 py-0.5 text-[11px] font-semibold text-[#be342a]">
                Blocked
              </span>
            </div>

            <div className="rounded-xl border-2 border-dashed border-[#f5b32e] bg-[#f5b32e]/15 p-2.5 text-[12px] font-semibold text-[#121738]">
              Premium report ($2.00) is $1.30 over your daily cap
            </div>

            <div className="flex flex-col gap-2.5 rounded-[14px] border-2 border-[#f5b32e] bg-white p-3">
              <div>
                <div className="text-[13px] font-bold text-[#121738]">
                  Limit increase requested
                </div>
                <div className="text-[11px] text-[#565d7d]">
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
              <div className="rounded-full bg-[#f5b32e] py-2 text-center text-[12px] font-semibold text-[#121738]">
                Approve with passkey
              </div>
            </div>

            <div className="mt-auto flex items-center justify-between rounded-[10px] bg-[#f3f5fa] px-2.5 py-2 text-[12px]">
              <div>
                <div className="font-semibold text-[#121738]">No fake hash</div>
                <div className="text-[11px] text-[#565d7d]">
                  Refused at simulation
                </div>
              </div>
              <span className="rounded-full bg-[#fceceb] px-2 py-0.5 text-[11px] font-semibold text-[#be342a]">
                3221
              </span>
            </div>
          </div>
        </div>
        </PixelDissolve>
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
              tone="denim"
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

        {/* Interactive Safety Guarantees FAQ */}
        <div data-reveal className="reveal-up mb-10">
          <h3 className="font-display mb-3 text-[20px] font-semibold text-[#121738]">
            How your funds stay safe
          </h3>
          <div className="space-y-2.5">
            {SAFETY_FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="overflow-hidden rounded-2xl border transition-colors"
                  style={{
                    borderColor: isOpen ? "#24367f" : "var(--border)",
                    background: "var(--surface)",
                  }}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex min-h-[52px] w-full items-center justify-between gap-4 px-5 py-3.5 text-left text-[15px] font-semibold text-[#121738]"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#565d7d] transition-transform duration-200 ${
                        isOpen ? "rotate-180 text-[#24367f]" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div
                      className="border-t px-5 py-3.5 text-[14px] leading-relaxed"
                      style={{
                        borderColor: "var(--border)",
                        color: "var(--text-muted)",
                      }}
                    >
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <PixelDissolve cols={16} rows={6} tone="denim" className="rounded-[20px]">
        <div
          data-reveal
          className="reveal-up blue-glass-panel flex flex-wrap items-center justify-between gap-5 rounded-[20px] p-7"
        >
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
        </PixelDissolve>
      </section>
    </div>
  );
}

/** Denim Blue Glass phone mockup displaying the active walkthrough scene (1, 2, or 3). */
function WalkthroughPhoneCard({ scene }: { scene: 1 | 2 | 3 }) {
  return (
    <div className="blue-glass-panel relative h-[515px] w-[296px] overflow-hidden rounded-[24px]">
      {/* Scene 1 */}
      <div className={`timeline-scene text-white ${scene === 1 ? "is-active" : ""}`}>
        <div className="tap-cursor tap-signup" aria-hidden="true" />
        <div className="flex items-center justify-between text-[12px]">
          <strong className="font-display text-[14px] text-white">
            {APP_CONFIG.name}
          </strong>
          <span className="rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold">
            Sign up
          </span>
        </div>
        <div className="pt-2">
          <div className="font-display text-[20px] leading-tight font-bold">
            Passkey smart wallet
          </div>
          <div className="mt-1 text-[12px] text-[#d7dff4]">
            No seed phrase · Sponsored Testnet deploy
          </div>
        </div>
        <div className="rounded-full bg-[#f5b32e] py-2.5 text-center text-[13px] font-semibold text-[#121738]">
          Create wallet with passkey
        </div>
        <div className="rounded-2xl border border-white/20 bg-white/10 p-3.5 text-center">
          <div className="text-[12px] font-bold">Device passkey confirmed</div>
          <div className="mt-0.5 text-[11px] text-[#d7dff4]">
            Touch ID / Face ID verified
          </div>
        </div>
        <div className="mt-auto flex items-center justify-between rounded-xl border border-[#4fd1a5]/40 bg-[#4fd1a5]/15 px-3 py-2.5 text-[12px]">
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

      {/* Scene 2 */}
      <div className={`timeline-scene text-white ${scene === 2 ? "is-active" : ""}`}>
        <div className="tap-cursor tap-pay" aria-hidden="true" />
        <div className="flex items-center justify-between text-[12px]">
          <strong className="font-display text-[14px] text-white">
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
          <div className="font-display tabular-nums text-[20px] font-semibold">
            $0.75 left
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/20">
            <div className="h-full w-3/4 rounded-full bg-white" />
          </div>
        </div>
        <div className="rounded-xl border border-white/20 bg-white/10 p-2.5 text-[12px]">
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

      {/* Scene 3 */}
      <div className={`timeline-scene text-white ${scene === 3 ? "is-active" : ""}`}>
        <div className="tap-cursor tap-approve" aria-hidden="true" />
        <div className="flex items-center justify-between text-[12px]">
          <strong>Owner approval</strong>
          <span className="rounded-full bg-[#ff8a7a]/20 px-2 py-0.5 text-[11px] font-semibold text-[#ff8a7a]">
            Blocked · 3221
          </span>
        </div>
        <div className="rounded-xl border-2 border-dashed border-[#f5b32e] bg-[#f5b32e]/15 p-2.5 text-[12px] font-semibold">
          Premium report ($2.00) exceeds $0.70 left
        </div>
        <div className="flex flex-col gap-2.5 rounded-[14px] border-2 border-[#f5b32e] bg-white/10 p-3">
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
  );
}
