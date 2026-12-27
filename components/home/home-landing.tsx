"use client";

import { useEffect, useState } from "react";
import { APP_CONFIG } from "@/lib/config";

interface HomeLandingProps {
  busy: boolean;
  error: string | null;
  passkeySupported: boolean;
  onCreateWallet: () => void;
  onSignIn: () => void;
}

export function HomeLanding({
  busy,
  error,
  passkeySupported,
  onCreateWallet,
  onSignIn,
}: HomeLandingProps) {
  const [scene, setScene] = useState<1 | 2 | 3>(1);

  useEffect(() => {
    const chapters = document.querySelectorAll<HTMLElement>("[data-home-chapter]");
    if (!chapters.length) return;
    const observer = new IntersectionObserver(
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
      { rootMargin: "-32% 0px -42% 0px", threshold: 0.1 },
    );
    chapters.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="mx-auto max-w-[1240px] px-6 pt-7 pb-16">
      {/* Top nav */}
      <header className="mb-10 flex items-center justify-between gap-4">
        <div className="font-display flex items-center gap-2.5 text-[20px] font-bold text-[#24367f] dark:text-[#f3f5fa]">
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

      {/* 1. Opening Hero: Headline + CTAs + 3 fanned PocketCap UI mockups */}
      <section className="mb-14 grid min-h-[540px] grid-cols-1 items-center gap-9 lg:grid-cols-[1fr_1.3fr]">
        <div>
          <h1 className="font-display mb-4 text-[38px] leading-[1.06] font-bold tracking-[-0.025em] lg:text-[52px]">
            {APP_CONFIG.tagline}
          </h1>
          <p
            className="mb-7 max-w-[470px] text-[16px] leading-[1.58]"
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

        {/* 3-card UI Mockup Triad (1 straight center, 2 slanting flanks) */}
        <div
          className="triad-stage"
          aria-label="PocketCap UI preview: Agent chat, Wallet pocket, and Owner approval"
        >
          {/* Left slanted card */}
          <div className="triad-card triad-card-left">
            <div className="flex items-center justify-between text-[12px]" style={{ color: "var(--text-muted)" }}>
              <strong style={{ color: "var(--text)" }}>Agent chat</strong>
              <span>x402 Testnet</span>
            </div>
            <div className="max-w-[88%] self-end rounded-[12px_12px_4px_12px] bg-[#24367f] px-3 py-2 text-[12px] text-white">
              Buy the weather and market brief.
            </div>
            <div className="rounded-xl border p-2.5 text-[12px]" style={{ borderColor: "var(--border)" }}>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Market brief</span>
                <span className="tabular-nums">$0.25</span>
              </div>
              <div className="text-[11px] font-medium" style={{ color: "var(--paid)" }}>
                Price received · Signed · Settled · Data delivered
              </div>
            </div>
            <div className="rounded-xl border p-2.5 text-[12px]" style={{ borderColor: "var(--border)" }}>
              <div className="mb-1 flex justify-between font-semibold">
                <span>Weather snapshot</span>
                <span className="tabular-nums">$0.05</span>
              </div>
              <div className="text-[11px] font-medium" style={{ color: "var(--paid)" }}>
                Settled · 2a19...90be
              </div>
            </div>
            <div
              className="mt-auto flex items-center justify-between rounded-[10px] px-2.5 py-2 text-[12px]"
              style={{ background: "var(--bg)" }}
            >
              <div>
                <div className="font-semibold">Lagos · 30°C</div>
                <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                  Sample data · Paid on-chain
                </div>
              </div>
              <span
                className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                style={{ background: "var(--paid-bg)", color: "var(--paid)" }}
              >
                Paid
              </span>
            </div>
          </div>

          {/* Center straight foreground card */}
          <div className="triad-card triad-card-center">
            <div className="flex items-center justify-between text-[12px]">
              <strong className="font-display text-[14px] text-[#24367f] dark:text-[#f3f5fa]">
                {APP_CONFIG.name}
              </strong>
              <span
                className="tabular-nums inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-semibold"
                style={{ borderColor: "var(--border)", background: "var(--bg)" }}
              >
                <span className="active-dot h-1.5 w-1.5" />
                CA6FXC...IGTB
              </span>
            </div>

            <div>
              <div className="text-[12px]" style={{ color: "var(--text-muted)" }}>
                Wallet balance
              </div>
              <div className="font-display tabular-nums text-[32px] leading-tight font-bold">
                $19.70
                <span className="ml-1 text-[13px] font-medium" style={{ color: "var(--text-muted)" }}>
                  USDC
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-full bg-[#24367f] py-2 text-center text-[12px] font-semibold text-white">
                Send
              </div>
              <div
                className="rounded-full border py-2 text-center text-[12px] font-semibold"
                style={{ borderColor: "var(--border)", background: "var(--bg)" }}
              >
                Receive
              </div>
            </div>

            <div className="pocket-shell rounded-[14px_14px_26px_26px] px-3.5 pt-3.5 pb-4">
              <div className="stitch-line relative z-10 mb-2 flex items-baseline justify-between pt-2.5 text-[11px]">
                <span>Daily limit (24h)</span>
                <strong className="tabular-nums text-[13px] text-[#f5b32e]">$1.00</strong>
              </div>
              <div className="font-display tabular-nums relative z-10 text-[22px] font-semibold">
                $0.70 left
              </div>
              <div className="tabular-nums relative z-10 mt-0.5 mb-2.5 text-[11px] text-[#d7dff4]">
                $0.30 spent · Expires in 7 days
              </div>
              <div className="relative z-10 h-1.5 overflow-hidden rounded-full bg-white/20">
                <div className="h-full w-[70%] rounded-full bg-white" />
              </div>
            </div>

            <div
              className="flex items-center justify-between rounded-[10px] px-2.5 py-2 text-[12px]"
              style={{ background: "var(--bg)" }}
            >
              <div>
                <div className="font-semibold">Market brief</div>
                <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                  Agent · 2m ago
                </div>
              </div>
              <strong className="tabular-nums">-$0.25</strong>
            </div>
          </div>

          {/* Right slanted card */}
          <div className="triad-card triad-card-right">
            <div className="flex items-center justify-between text-[12px]">
              <strong>Owner approval</strong>
              <span
                className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                style={{ background: "var(--stop-bg)", color: "var(--stop)" }}
              >
                Blocked
              </span>
            </div>

            <div className="rounded-xl border-2 border-dashed border-[#f5b32e] bg-[#f5b32e]/15 p-2.5 text-[12px] font-semibold">
              Premium report ($2.00) is $1.30 over your daily cap
            </div>

            <div className="flex flex-col gap-2.5 rounded-[14px] border-2 border-[#f5b32e] p-3">
              <div>
                <div className="text-[13px] font-bold">Limit increase requested</div>
                <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                  Smart account refused payment on-chain (error 3221).
                </div>
              </div>
              <div
                className="tabular-nums grid grid-cols-3 gap-1.5 rounded-lg p-2 text-[11px]"
                style={{ background: "var(--bg)" }}
              >
                <div>
                  <div style={{ color: "var(--text-muted)" }}>Current</div>
                  <strong>$1.00</strong>
                </div>
                <div>
                  <div style={{ color: "var(--text-muted)" }}>Spent</div>
                  <strong>$0.30</strong>
                </div>
                <div>
                  <div style={{ color: "var(--text-muted)" }}>New</div>
                  <strong>$3.00</strong>
                </div>
              </div>
              <div className="rounded-full bg-[#f5b32e] py-2 text-center text-[12px] font-semibold text-[#121738]">
                Approve with passkey
              </div>
            </div>

            <div
              className="mt-auto flex items-center justify-between rounded-[10px] px-2.5 py-2 text-[12px]"
              style={{ background: "var(--bg)" }}
            >
              <div>
                <div className="font-semibold">No fake hash</div>
                <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                  Refused at simulation
                </div>
              </div>
              <span
                className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                style={{ background: "var(--stop-bg)", color: "var(--stop)" }}
              >
                3221
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Scroll-driven Interactive Showcase (after the 3 hero mockups) */}
      <section
        className="mb-16 grid grid-cols-1 items-start gap-10 border-t pt-16 lg:grid-cols-[1fr_1.1fr]"
        style={{ borderColor: "var(--border)" }}
      >
        <div className="flex flex-col gap-6 lg:gap-28 lg:pt-6 lg:pb-20">
          {[
            {
              id: 1 as const,
              tag: "01 · Passkey sign-up",
              title: "Create your smart wallet in seconds",
              copy: 'Tap "Create wallet with passkey" and confirm with Face ID, Touch ID, or device PIN. No seed phrase to write down — our relay sponsors the Stellar Testnet deployment fee.',
            },
            {
              id: 2 as const,
              tag: "02 · Daily allowance & x402",
              title: "Set a cap and let the agent pay per call",
              copy: "Pick a rolling 24-hour USDC limit ($1, $5, or $10). The agent buys allowlisted data via real HTTP 402 payments on Testnet, with every receipt and hash logged live.",
            },
            {
              id: 3 as const,
              tag: "03 · Human-in-the-loop",
              title: "Blocked over limit until you approve",
              copy: 'If an item costs more than what is left, your smart account rejects it on-chain (error 3221). Tap "Approve with passkey" to raise the cap and let the agent retry.',
            },
          ].map((item) => {
            const active = scene === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-home-chapter={item.id}
                onClick={() => setScene(item.id)}
                className="rounded-2xl border p-6 text-left transition-all duration-300"
                style={{
                  borderColor: active ? "#24367f" : "var(--border)",
                  background: "var(--surface)",
                  opacity: active ? 1 : 0.62,
                }}
              >
                <div className="font-display mb-1.5 text-[13px] font-bold text-[#24367f] dark:text-[#9db1ff]">
                  {item.tag}
                </div>
                <h2 className="font-display mb-2 text-[22px] font-semibold">
                  {item.title}
                </h2>
                <p className="text-[14px] leading-relaxed" style={{ color: "var(--text-muted)" }}>
                  {item.copy}
                </p>
              </button>
            );
          })}
        </div>

        {/* Sticky animated walkthrough preview card */}
        <div className="flex flex-col items-center lg:sticky lg:top-10">
          <div
            className="relative h-[500px] w-[296px] overflow-hidden rounded-[24px] border p-4 shadow-xl"
            style={{
              borderColor: "var(--border)",
              background: "var(--surface)",
            }}
          >
            {scene === 1 && (
              <div className="relative flex h-full flex-col gap-3">
                <div className="tap-cursor tap-signup" aria-hidden="true" />
                <div className="flex items-center justify-between text-[12px]">
                  <strong className="font-display text-[14px] text-[#24367f] dark:text-[#f3f5fa]">
                    {APP_CONFIG.name}
                  </strong>
                  <span
                    className="rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                    style={{ borderColor: "var(--border)", background: "var(--bg)" }}
                  >
                    Sign up
                  </span>
                </div>
                <div className="pt-2">
                  <div className="font-display text-[20px] font-bold">
                    Passkey smart wallet
                  </div>
                  <div className="mt-1 text-[12px]" style={{ color: "var(--text-muted)" }}>
                    No seed phrase · Sponsored Testnet deploy
                  </div>
                </div>
                <div className="rounded-full bg-[#24367f] py-2.5 text-center text-[13px] font-semibold text-white">
                  Create wallet with passkey
                </div>
                <div
                  className="rounded-2xl border p-3.5 text-center"
                  style={{ borderColor: "var(--border)", background: "var(--bg)" }}
                >
                  <div className="text-[12px] font-bold text-[#24367f] dark:text-[#9db1ff]">
                    Device passkey confirmed
                  </div>
                  <div className="mt-0.5 text-[11px]" style={{ color: "var(--text-muted)" }}>
                    Touch ID / Face ID verified
                  </div>
                </div>
                <div
                  className="mt-auto flex items-center justify-between rounded-xl px-3 py-2.5 text-[12px]"
                  style={{ background: "var(--paid-bg)" }}
                >
                  <div className="flex items-center gap-2">
                    <span className="active-dot" />
                    <div>
                      <div className="font-semibold" style={{ color: "var(--paid)" }}>
                        Wallet active
                      </div>
                      <div className="tabular-nums text-[11px]">
                        CA6FXC...IGTB · $0.00 fee
                      </div>
                    </div>
                  </div>
                  <span className="font-semibold" style={{ color: "var(--paid)" }}>
                    Live
                  </span>
                </div>
              </div>
            )}

            {scene === 2 && (
              <div className="relative flex h-full flex-col gap-3">
                <div className="tap-cursor tap-pay" aria-hidden="true" />
                <div className="flex items-center justify-between text-[12px]">
                  <strong className="font-display text-[14px] text-[#24367f] dark:text-[#f3f5fa]">
                    Daily limit
                  </strong>
                  <span
                    className="tabular-nums rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                    style={{ borderColor: "var(--border)", background: "var(--bg)" }}
                  >
                    $1.00 / 24h
                  </span>
                </div>
                <div className="tabular-nums grid grid-cols-3 gap-2 text-center text-[12px] font-semibold">
                  <div className="rounded-lg border-2 border-[#f5b32e] bg-[#f5b32e]/20 py-2">
                    $1
                  </div>
                  <div className="rounded-lg border py-2" style={{ borderColor: "var(--border)" }}>
                    $5
                  </div>
                  <div className="rounded-lg border py-2" style={{ borderColor: "var(--border)" }}>
                    $10
                  </div>
                </div>
                <div className="pocket-shell rounded-[14px_14px_24px_24px] p-3.5">
                  <div className="stitch-line mb-1.5 flex justify-between pt-2 text-[11px]">
                    <span>Agent allowance</span>
                    <strong className="tabular-nums text-[#f5b32e]">$1.00</strong>
                  </div>
                  <div className="font-display tabular-nums text-[20px] font-semibold">
                    $0.75 left
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/20">
                    <div className="h-full w-3/4 rounded-full bg-white" />
                  </div>
                </div>
                <div className="rounded-xl border p-2.5 text-[12px]" style={{ borderColor: "var(--border)" }}>
                  <div className="mb-1 flex justify-between font-semibold">
                    <span>Market brief</span>
                    <span className="tabular-nums">$0.25</span>
                  </div>
                  <div className="text-[11px] font-medium" style={{ color: "var(--paid)" }}>
                    402 received · Signed · Settled
                  </div>
                </div>
                <div
                  className="mt-auto flex items-center justify-between rounded-xl px-3 py-2.5 text-[12px]"
                  style={{ background: "var(--bg)" }}
                >
                  <div>
                    <div className="font-semibold">Testnet hash verified</div>
                    <div className="tabular-nums text-[11px]" style={{ color: "var(--text-muted)" }}>
                      8f4a...c21d
                    </div>
                  </div>
                  <span
                    className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                    style={{ background: "var(--paid-bg)", color: "var(--paid)" }}
                  >
                    Paid
                  </span>
                </div>
              </div>
            )}

            {scene === 3 && (
              <div className="relative flex h-full flex-col gap-3">
                <div className="tap-cursor tap-approve" aria-hidden="true" />
                <div className="flex items-center justify-between text-[12px]">
                  <strong>Owner approval</strong>
                  <span
                    className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                    style={{ background: "var(--stop-bg)", color: "var(--stop)" }}
                  >
                    Blocked · 3221
                  </span>
                </div>
                <div className="rounded-xl border-2 border-dashed border-[#f5b32e] bg-[#f5b32e]/15 p-2.5 text-[12px] font-semibold">
                  Premium report ($2.00) exceeds $0.70 left
                </div>
                <div className="flex flex-col gap-2.5 rounded-[14px] border-2 border-[#f5b32e] p-3">
                  <div className="text-[13px] font-bold">Raise daily limit to $3.00?</div>
                  <div
                    className="tabular-nums grid grid-cols-3 gap-1.5 rounded-lg p-2 text-[11px]"
                    style={{ background: "var(--bg)" }}
                  >
                    <div>
                      <div style={{ color: "var(--text-muted)" }}>Now</div>
                      <strong>$1.00</strong>
                    </div>
                    <div>
                      <div style={{ color: "var(--text-muted)" }}>Spent</div>
                      <strong>$0.30</strong>
                    </div>
                    <div>
                      <div style={{ color: "var(--text-muted)" }}>New</div>
                      <strong>$3.00</strong>
                    </div>
                  </div>
                  <div className="rounded-full bg-[#f5b32e] py-2.5 text-center text-[12px] font-semibold text-[#121738]">
                    Approve with passkey
                  </div>
                </div>
                <div
                  className="mt-auto flex items-center justify-between rounded-xl px-3 py-2.5 text-[12px]"
                  style={{ background: "var(--paid-bg)" }}
                >
                  <div>
                    <div className="font-semibold" style={{ color: "var(--paid)" }}>
                      Limit raised to $3.00
                    </div>
                    <div className="text-[11px]">Agent retries &amp; settles $2.00</div>
                  </div>
                  <span className="font-semibold" style={{ color: "var(--paid)" }}>
                    Done
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 flex gap-2" role="tablist" aria-label="Walkthrough scenes">
            {([1, 2, 3] as const).map((n) => (
              <button
                key={n}
                type="button"
                aria-label={`Scene ${n}`}
                onClick={() => setScene(n)}
                className="h-1.5 rounded-full transition-all duration-200"
                style={{
                  width: scene === n ? 40 : 24,
                  background: scene === n ? "#24367f" : "var(--border)",
                }}
              />
            ))}
          </div>
        </div>
      </section>

      {/* 3. Built for anyone letting an agent spend + Closing CTA */}
      <section className="border-t pt-14" style={{ borderColor: "var(--border)" }}>
        <div className="mb-6 max-w-[560px]">
          <h2 className="font-display mb-2 text-[30px] leading-tight font-bold">
            Built for anyone letting an agent spend
          </h2>
          <p className="text-[15px]" style={{ color: "var(--text-muted)" }}>
            Keep full ownership in your passkey while your agent pays for APIs inside a hard on-chain allowance.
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
              <h3 className="font-display mb-1.5 text-[17px] font-semibold">
                {card.title}
              </h3>
              <p className="text-[14px]" style={{ color: "var(--text-muted)" }}>
                {card.desc}
              </p>
            </div>
          ))}
        </div>

        <div className="pocket-shell flex flex-wrap items-center justify-between gap-5 rounded-[20px] p-7">
          <div className="relative z-10">
            <h3 className="font-display mb-1 text-[24px] font-bold text-white">
              Try {APP_CONFIG.name} on {APP_CONFIG.networkLabel}
            </h3>
            <p className="text-[14px] text-[#d7dff4]">
              Create a passkey smart wallet, claim free test USDC, and test a real x402 payment in under a minute.
            </p>
          </div>
          <div className="relative z-10 flex flex-wrap gap-3">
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
