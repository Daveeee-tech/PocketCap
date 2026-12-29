"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView } from "framer-motion";
import {
  Check,
  KeyRound,
  Loader2,
  Lock,
  Send,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { APP_CONFIG } from "@/lib/config";

type FeatureId =
  | "passkey"
  | "limit"
  | "x402"
  | "approval"
  | "send-revoke";

type StepIndex = 0 | 1 | 2;

interface FeatureSceneConfig {
  id: FeatureId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  pills: [string, string, string];
  step1Alert?: boolean;
  caption: string;
}

const SCENE_DURATION_MS = 4800;
const STEP_2_AT = 0.31; // ~1.5s
const STEP_3_AT = 0.64; // ~3.1s

const FEATURES: readonly FeatureSceneConfig[] = [
  {
    id: "passkey",
    label: "Passkey Wallet",
    icon: KeyRound,
    pills: ["Creating passkey", "Deploying wallet", "Wallet active"],
    caption: "Deploy a v0.8.0 smart account on Stellar Testnet with zero gas fees.",
  },
  {
    id: "limit",
    label: "Daily Limit",
    icon: ShieldCheck,
    pills: ["Selecting $1.00 cap", "Signing rule", "Allowance live"],
    caption: "Enforce a rolling 24-hour USDC spending cap with a 7-day expiry on-chain.",
  },
  {
    id: "x402",
    label: "x402 Payments",
    icon: Zap,
    pills: ["Reading 402 quote", "Settling on-chain", "Paid & delivered"],
    caption: "Agent pays allowlisted HTTP 402 data APIs via our policy-aware facilitator.",
  },
  {
    id: "approval",
    label: "Passkey Approval",
    icon: Lock,
    pills: ["Blocked · 3221", "Approving $3.00 cap", "Approved & settled"],
    step1Alert: true,
    caption: "Over-limit buys fail on-chain until you raise the cap with your passkey.",
  },
  {
    id: "send-revoke",
    label: "Send & Revoke",
    icon: Send,
    pills: ["Checking trustline", "Signing as owner", "Sent & rule revoked"],
    caption: "Owner sends work via Default rule [0], and revoking removes the full agent rule.",
  },
] as const;

const SPRING = { type: "spring" as const, stiffness: 320, damping: 28 };

/** Smoothly counts a numeric value up or down via requestAnimationFrame. */
function AnimatedNumber({
  value,
  prefix = "$",
  decimals = 2,
  suffix = "",
  className = "",
}: {
  value: number;
  prefix?: string;
  decimals?: number;
  suffix?: string;
  className?: string;
}) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const from = prevRef.current;
    const to = value;
    prevRef.current = to;
    if (from === to) {
      setDisplay(to);
      return;
    }

    const duration = 560;
    const start = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      // easeOutCubic
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(from + (to - from) * eased);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setDisplay(to);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {display.toFixed(decimals)}
      {suffix}
    </span>
  );
}

/** Central floating pill that morphs across steps 1 -> 2 -> 3 with concentric ripple rings on success. */
function FloatingStatusPill({
  step,
  pills,
  step1Alert,
}: {
  step: StepIndex;
  pills: [string, string, string];
  step1Alert?: boolean;
}) {
  const isSuccess = step === 2;
  const isAlert = step === 0 && step1Alert;
  const text = pills[step];

  return (
    <div className="pointer-events-none relative flex items-center justify-center">
      {/* Expanding concentric ripple rings on success state */}
      <AnimatePresence>
        {isSuccess && (
          <>
            {[0, 0.22, 0.44].map((delay) => (
              <motion.span
                key={`ripple-${delay}`}
                initial={{ opacity: 0.45, scale: 0.8 }}
                animate={{ opacity: 0, scale: 2.35 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 1.35, delay, ease: "easeOut" }}
                className="absolute h-11 w-40 rounded-full border-2 border-[#0e7a5a]/45"
              />
            ))}
          </>
        )}
      </AnimatePresence>

      <motion.div
        layout
        transition={SPRING}
        className="relative z-10 inline-flex min-h-[42px] items-center gap-2.5 rounded-full border px-4 py-2 text-[13px] font-semibold shadow-lg"
        style={{
          background: isSuccess
            ? "#121738"
            : isAlert
              ? "#fceceb"
              : "rgba(255, 255, 255, 0.96)",
          borderColor: isSuccess
            ? "#121738"
            : isAlert
              ? "rgba(190, 52, 42, 0.4)"
              : "rgba(36, 54, 127, 0.18)",
          color: isSuccess ? "#ffffff" : isAlert ? "#be342a" : "#121738",
          boxShadow: isSuccess
            ? "0 12px 28px rgba(18, 23, 56, 0.28)"
            : "0 10px 26px rgba(18, 23, 56, 0.12)",
        }}
      >
        <AnimatePresence mode="wait" initial={false}>
          {isSuccess ? (
            <motion.span
              key="check"
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.5, opacity: 0 }}
              transition={SPRING}
              className="flex h-5 w-5 items-center justify-center rounded-full bg-[#0e7a5a] text-white"
            >
              <Check className="h-3.5 w-3.5 stroke-[3]" />
            </motion.span>
          ) : isAlert ? (
            <motion.span
              key="alert"
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.5, opacity: 0 }}
              transition={SPRING}
              className="flex h-5 w-5 items-center justify-center text-[#be342a]"
            >
              <ShieldAlert className="h-4 w-4" />
            </motion.span>
          ) : (
            <motion.span
              key="spin"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex h-5 w-5 items-center justify-center text-[#24367f]"
            >
              <Loader2 className="h-4 w-4 animate-spin" />
            </motion.span>
          )}
        </AnimatePresence>

        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={text}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
          >
            {text}
          </motion.span>
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

/** Animated Main Stage (left/center) for each of the 5 real PocketCap features. */
function MainStageScene({
  featureId,
  step,
}: {
  featureId: FeatureId;
  step: StepIndex;
}) {
  if (featureId === "passkey") {
    return (
      <div className="flex h-full flex-col justify-between gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#24367f] text-white">
              <KeyRound className="h-3.5 w-3.5" />
            </span>
            <div>
              <div className="text-[14px] font-semibold text-[#121738]">
                Passkey smart account
              </div>
              <div className="text-[12px] text-[#565d7d]">
                OpenZeppelin v0.8.0 · Fee-sponsored relay
              </div>
            </div>
          </div>
          <span
            className="rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors"
            style={{
              background: step === 2 ? "#e7f5f0" : "#e9ecf5",
              color: step === 2 ? "#0e7a5a" : "#24367f",
            }}
          >
            {step === 2 ? "Deployed" : "Testnet"}
          </span>
        </div>

        {/* Visual flow: Passkey -> Relay -> Smart Account */}
        <div className="grid grid-cols-3 items-center gap-2.5">
          {[
            { title: "Device passkey", sub: "Touch ID / PIN", done: step >= 0 },
            { title: "PocketCap relay", sub: "$0.00 fee", done: step >= 1 },
            { title: "Smart account", sub: "CA6F...IGTB", done: step >= 2 },
          ].map((node, i) => (
            <motion.div
              key={node.title}
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{
                opacity: node.done ? 1 : 0.42,
                y: 0,
                scale: step === i ? 1.03 : 1,
              }}
              transition={{ ...SPRING, delay: i * 0.08 }}
              className="rounded-2xl border p-3 text-center"
              style={{
                borderColor:
                  step === i
                    ? "#24367f"
                    : node.done
                      ? "rgba(14, 122, 90, 0.35)"
                      : "#d8dceb",
                background:
                  step === i ? "#ffffff" : node.done ? "#f8fcfb" : "#f3f5fa",
              }}
            >
              <div className="text-[12px] font-semibold text-[#121738]">
                {node.title}
              </div>
              <div className="tabular-nums mt-0.5 text-[11px] text-[#565d7d]">
                {node.sub}
              </div>
            </motion.div>
          ))}
        </div>

        {/* Bottom verified address card */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: step >= 1 ? 1 : 0.45, y: 0 }}
          transition={SPRING}
          className="flex items-center justify-between rounded-2xl border border-[#d8dceb] bg-white px-4 py-3"
        >
          <div className="flex items-center gap-2.5">
            <span
              className={
                step === 2
                  ? "active-dot"
                  : "h-2 w-2 rounded-full bg-[#aeb6da]"
              }
            />
            <div>
              <div className="tabular-nums text-[13px] font-semibold text-[#121738]">
                {step >= 1 ? "CA6FXC...IGTB" : "Deriving contract ID..."}
              </div>
              <div className="text-[11px] text-[#565d7d]">
                {step === 2
                  ? "Owner passkey verified on Default rule [0]"
                  : "Waiting for Stellar Testnet confirmation"}
              </div>
            </div>
          </div>
          <span className="tabular-nums text-[12px] font-semibold text-[#0e7a5a]">
            {step === 2 ? "+$10.00 USDC" : "Sponsored"}
          </span>
        </motion.div>
      </div>
    );
  }

  if (featureId === "limit") {
    const presets = [
      { label: "$1", active: true },
      { label: "$5", active: false },
      { label: "$10", active: false },
    ];
    return (
      <div className="relative flex h-full flex-col justify-between gap-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[14px] font-semibold text-[#121738]">
              Agent spending allowance
            </div>
            <div className="text-[12px] text-[#565d7d]">
              Scoped strictly to USDC transfers · 24h rolling window
            </div>
          </div>
          <span className="rounded-full bg-[#f5b32e]/20 px-2.5 py-1 text-[11px] font-semibold text-[#121738]">
            7-day expiry
          </span>
        </div>

        {/* Preset selector with animated cursor dot */}
        <div className="relative grid grid-cols-3 gap-2.5">
          <motion.span
            aria-hidden="true"
            animate={{
              x: step === 0 ? 34 : step === 1 ? 150 : 210,
              y: step === 0 ? 22 : step === 1 ? 76 : 92,
              scale: step === 1 ? 0.8 : 1,
              opacity: step === 2 ? 0 : 1,
            }}
            transition={SPRING}
            className="pointer-events-none absolute top-0 left-0 z-20 h-6 w-6 rounded-full border-2 border-white bg-[#121738]/30 shadow-md backdrop-blur-[2px]"
          />

          {presets.map((p, i) => (
            <motion.div
              key={p.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{
                opacity: 1,
                y: 0,
                scale: p.active && step >= 1 ? 1.03 : 1,
              }}
              transition={{ ...SPRING, delay: i * 0.07 }}
              className="tabular-nums rounded-2xl border py-3 text-center text-[16px] font-bold"
              style={{
                borderColor: p.active ? "#f5b32e" : "#d8dceb",
                background: p.active ? "rgba(245, 179, 46, 0.18)" : "#ffffff",
                color: "#121738",
              }}
            >
              {p.label}
              <div className="text-[11px] font-medium text-[#565d7d]">
                per 24h
              </div>
            </motion.div>
          ))}
        </div>

        {/* Rule safety summary */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...SPRING, delay: 0.14 }}
          className="flex items-center justify-between rounded-2xl border border-[#d8dceb] bg-white px-4 py-3 text-[12px]"
        >
          <div>
            <div className="font-semibold text-[#121738]">
              Rule: pocketcap-agent
            </div>
            <div className="text-[#565d7d]">
              Transfer only · Approve &amp; admin calls blocked (#3223)
            </div>
          </div>
          <span
            className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
            style={{
              background: step === 2 ? "#e7f5f0" : "#f3f5fa",
              color: step === 2 ? "#0e7a5a" : "#565d7d",
            }}
          >
            {step === 2 ? "Active" : "Pending"}
          </span>
        </motion.div>
      </div>
    );
  }

  if (featureId === "x402") {
    return (
      <div className="flex h-full flex-col justify-between gap-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[14px] font-semibold text-[#121738]">
              Autonomous x402 purchase
            </div>
            <div className="text-[12px] text-[#565d7d]">
              GET /api/agent/services/market-brief
            </div>
          </div>
          <span className="tabular-nums rounded-full bg-[#e9ecf5] px-2.5 py-1 text-[11px] font-semibold text-[#24367f]">
            HTTP 402 · $0.25
          </span>
        </div>

        {/* Sliding USDC payment token between Agent Pocket and Data API */}
        <div className="relative flex items-center justify-between rounded-2xl border border-[#d8dceb] bg-white px-4 py-4">
          <div className="text-left">
            <div className="text-[12px] font-semibold text-[#24367f]">
              Agent Pocket
            </div>
            <div className="tabular-nums text-[11px] text-[#565d7d]">
              Rule #1 · USDC
            </div>
          </div>

          <div className="relative mx-3 flex-1">
            <div className="h-[2px] w-full rounded-full bg-[#d8dceb]" />
            <motion.div
              animate={{
                left: step === 0 ? "6%" : step === 1 ? "48%" : "86%",
                scale: step === 1 ? 1.08 : 1,
              }}
              transition={SPRING}
              className="tabular-nums absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#24367f] px-2.5 py-1 text-[11px] font-bold text-white shadow-md"
            >
              $0.25
            </motion.div>
          </div>

          <div className="text-right">
            <div className="text-[12px] font-semibold text-[#121738]">
              Market brief
            </div>
            <div className="text-[11px] text-[#565d7d]">Allowlisted API</div>
          </div>
        </div>

        {/* Compact receipt appearing on step 3 */}
        <motion.div
          animate={{
            opacity: step === 2 ? 1 : 0.55,
            y: step === 2 ? 0 : 6,
          }}
          transition={SPRING}
          className="flex items-center justify-between rounded-2xl border px-4 py-3 text-[12px]"
          style={{
            borderColor: step === 2 ? "rgba(14, 122, 90, 0.35)" : "#d8dceb",
            background: step === 2 ? "#e7f5f0" : "#ffffff",
          }}
        >
          <div>
            <div className="font-semibold text-[#121738]">
              Price received · Signed · Settled · Data delivered
            </div>
            <div className="tabular-nums text-[11px] text-[#565d7d]">
              {step === 2 ? "Testnet tx: bcef...cd7a" : "Policy-aware facilitator verifying..."}
            </div>
          </div>
          <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#0e7a5a]">
            {step === 2 ? "200 OK" : "402"}
          </span>
        </motion.div>
      </div>
    );
  }

  if (featureId === "approval") {
    return (
      <div className="relative flex h-full flex-col justify-between gap-3.5">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[14px] font-semibold text-[#121738]">
              Over-limit block &amp; passkey approval
            </div>
            <div className="text-[12px] text-[#565d7d]">
              Premium report ($2.00) vs $0.75 left in 24h cap
            </div>
          </div>
          <span
            className="rounded-full px-2.5 py-1 text-[11px] font-semibold"
            style={{
              background: step === 0 ? "#fceceb" : step === 2 ? "#e7f5f0" : "#f5b32e",
              color: step === 0 ? "#be342a" : step === 2 ? "#0e7a5a" : "#121738",
            }}
          >
            {step === 0 ? "Error #3221" : step === 1 ? "Signing..." : "Raised"}
          </span>
        </div>

        {/* Dashed gold overflow alert */}
        <motion.div
          animate={{
            borderColor: step === 2 ? "#0e7a5a" : "#f5b32e",
            backgroundColor:
              step === 2
                ? "rgba(14, 122, 90, 0.08)"
                : "rgba(245, 179, 46, 0.14)",
          }}
          className="rounded-2xl border-2 border-dashed px-4 py-3 text-[12px] font-semibold text-[#121738]"
        >
          {step === 2
            ? "Cap raised to $3.00 via passkey — agent retried & settled $2.00!"
            : "Smart account rejected $2.00 at simulation (Error #3221 — no fake hash)."}
        </motion.div>

        {/* Approval action bar with cursor tap */}
        <div className="relative flex items-center justify-between gap-3 rounded-2xl border border-[#d8dceb] bg-white px-4 py-3">
          <div className="tabular-nums text-[12px]">
            <div className="text-[#565d7d]">Daily limit</div>
            <div className="font-bold text-[#121738]">
              $1.00 → <span className="text-[#24367f]">$3.00</span>
            </div>
          </div>

          <motion.div
            animate={{ scale: step === 1 ? 0.95 : 1 }}
            transition={SPRING}
            className="relative rounded-full bg-[#f5b32e] px-4 py-2 text-[12px] font-semibold text-[#121738] shadow-sm"
          >
            {step === 2 ? "Approved" : "Approve with passkey"}
            {step === 1 && (
              <motion.span
                initial={{ scale: 1.4, opacity: 0 }}
                animate={{ scale: 0.9, opacity: 1 }}
                className="pointer-events-none absolute top-1/2 left-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#121738]/30"
              />
            )}
          </motion.div>
        </div>
      </div>
    );
  }

  // Feature 5: Send & Revoke
  return (
    <div className="flex h-full flex-col justify-between gap-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[14px] font-semibold text-[#121738]">
            Owner send &amp; one-click revoke
          </div>
          <div className="text-[12px] text-[#565d7d]">
            Default rule [0] stays independent · Revoke removes full rule
          </div>
        </div>
        <span className="rounded-full bg-[#e9ecf5] px-2.5 py-1 text-[11px] font-semibold text-[#24367f]">
          Rule #0
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={SPRING}
          className="rounded-2xl border border-[#d8dceb] bg-white p-3.5"
        >
          <div className="text-[11px] font-semibold text-[#565d7d]">
            Owner transfer
          </div>
          <div className="tabular-nums mt-1 text-[18px] font-bold text-[#121738]">
            -$0.50 USDC
          </div>
          <div className="mt-1 text-[11px] text-[#0e7a5a]">
            {step >= 1 ? "Trustline verified" : "Checking G... trustline"}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...SPRING, delay: 0.08 }}
          className="rounded-2xl border p-3.5"
          style={{
            borderColor:
              step === 2 ? "rgba(190, 52, 42, 0.35)" : "#d8dceb",
            background: step === 2 ? "#fceceb" : "#ffffff",
          }}
        >
          <div className="text-[11px] font-semibold text-[#565d7d]">
            Agent key rule
          </div>
          <div
            className="mt-1 text-[18px] font-bold"
            style={{ color: step === 2 ? "#be342a" : "#121738" }}
          >
            {step === 2 ? "Revoked" : "Active"}
          </div>
          <div className="mt-1 text-[11px] text-[#565d7d]">
            {step === 2 ? "Whole rule removed" : "Ready to revoke"}
          </div>
        </motion.div>
      </div>

      <div className="flex items-center justify-between rounded-2xl border border-[#d8dceb] bg-white px-4 py-2.5 text-[12px]">
        <span className="text-[#565d7d]">
          {step === 2
            ? "Owner send confirmed & agent access removed"
            : "Verifying Default rule [0] passkey signature"}
        </span>
        <span className="tabular-nums font-semibold text-[#0e7a5a]">
          {step === 2 ? "268f...8dfd" : "Testnet"}
        </span>
      </div>
    </div>
  );
}

/** Right-side live data panel whose numbers & bars animate smoothly per scene & step. */
function LiveTelemetryPanel({
  featureId,
  step,
}: {
  featureId: FeatureId;
  step: StepIndex;
}) {
  // Compute real live metrics for the active feature + step
  let balance = 10.0;
  let dailyCap = 1.0;
  let spent = 0.0;
  let statusText = "Active";
  let statusColor = "#0e7a5a";
  let badgeLine = "Stellar Testnet";

  if (featureId === "passkey") {
    balance = step === 2 ? 10.0 : 0.0;
    dailyCap = 0.0;
    spent = 0.0;
    statusText = step === 2 ? "Active" : step === 1 ? "Deploying" : "Passkey";
    statusColor = step === 2 ? "#0e7a5a" : "#24367f";
    badgeLine = step === 2 ? "CA6FXC...IGTB" : "Relay sponsored";
  } else if (featureId === "limit") {
    balance = 10.0;
    dailyCap = step >= 1 ? 1.0 : 0.0;
    spent = 0.0;
    statusText = step === 2 ? "Capped" : "Setting cap";
    statusColor = step === 2 ? "#0e7a5a" : "#24367f";
    badgeLine = "24h rolling · 7d expiry";
  } else if (featureId === "x402") {
    balance = step === 2 ? 9.75 : 10.0;
    dailyCap = 1.0;
    spent = step === 2 ? 0.25 : 0.0;
    statusText = step === 2 ? "Settled" : "Paying x402";
    statusColor = step === 2 ? "#0e7a5a" : "#24367f";
    badgeLine = step === 2 ? "Market brief · -$0.25" : "Awaiting settlement";
  } else if (featureId === "approval") {
    balance = step === 2 ? 7.75 : 9.75;
    dailyCap = step >= 1 ? 3.0 : 1.0;
    spent = step === 2 ? 2.25 : 0.25;
    statusText = step === 0 ? "Blocked" : step === 1 ? "Approving" : "Approved";
    statusColor = step === 0 ? "#be342a" : "#0e7a5a";
    badgeLine = step === 2 ? "Premium report · -$2.00" : "Error #3221";
  } else if (featureId === "send-revoke") {
    balance = step === 2 ? 7.25 : 7.75;
    dailyCap = step === 2 ? 0.0 : 3.0;
    spent = step === 2 ? 0.0 : 2.25;
    statusText = step === 2 ? "Revoked" : "Owner active";
    statusColor = step === 2 ? "#be342a" : "#0e7a5a";
    badgeLine = step === 2 ? "Agent rule removed" : "Default rule [0]";
  }

  const remaining = Math.max(0, dailyCap - spent);
  const fillPct = dailyCap > 0 ? Math.round((remaining / dailyCap) * 100) : 0;

  return (
    <div className="flex h-full flex-col justify-between gap-4 rounded-2xl border border-[#d8dceb] bg-white p-5">
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-semibold text-[#565d7d]">
          Live wallet state
        </span>
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
          style={{
            background:
              statusColor === "#be342a"
                ? "#fceceb"
                : statusColor === "#0e7a5a"
                  ? "#e7f5f0"
                  : "#e9ecf5",
            color: statusColor,
          }}
        >
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ background: statusColor }}
          />
          {statusText}
        </span>
      </div>

      <div>
        <div className="text-[12px] text-[#565d7d]">USDC balance</div>
        <div className="font-display mt-0.5 text-[32px] leading-none font-bold text-[#121738]">
          <AnimatedNumber value={balance} />
        </div>
      </div>

      {/* Mini Denim Pocket meter */}
      <div className="pocket-shell rounded-[14px_14px_24px_24px] px-4 pt-3.5 pb-4">
        <div className="stitch-line relative z-10 mb-2 flex items-baseline justify-between pt-2 text-[11px]">
          <span className="text-[#e6ebf8]">24h daily cap</span>
          <strong className="text-[13px] text-[#f5b32e]">
            <AnimatedNumber value={dailyCap} />
          </strong>
        </div>

        <div className="font-display relative z-10 text-[20px] font-semibold text-white">
          <AnimatedNumber value={remaining} suffix=" left" />
        </div>

        <div className="relative z-10 mt-0.5 mb-2.5 text-[11px] text-[#d7dff4]">
          <AnimatedNumber value={spent} suffix=" spent · " />
          <AnimatedNumber value={fillPct} prefix="" decimals={0} suffix="% left" />
        </div>

        <div className="relative z-10 h-1.5 overflow-hidden rounded-full bg-white/20">
          <motion.div
            animate={{ width: `${fillPct}%` }}
            transition={SPRING}
            className="h-full rounded-full bg-white"
          />
        </div>
      </div>

      <div className="flex items-center justify-between rounded-xl bg-[#f3f5fa] px-3 py-2 text-[12px]">
        <span className="text-[#565d7d]">Latest event</span>
        <strong className="tabular-nums text-[#121738]">{badgeLine}</strong>
      </div>
    </div>
  );
}

export function ProductDemoShowcase() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const inView = useInView(sectionRef, { amount: 0.25 });

  const [activeIndex, setActiveIndex] = useState(0);
  const [progress, setProgress] = useState(0); // 0 -> 1 inside current scene
  const [hovered, setHovered] = useState(false);

  const elapsedRef = useRef(0);
  const lastFrameRef = useRef<number | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const goToIndex = useCallback((nextIndex: number) => {
    const wrapped = (nextIndex + FEATURES.length) % FEATURES.length;
    elapsedRef.current = 0;
    lastFrameRef.current = null;
    setProgress(0);
    setActiveIndex(wrapped);
  }, []);

  // Single clean requestAnimationFrame clock — pauses on hover or out-of-view, never duplicates timers
  useEffect(() => {
    if (!inView || hovered) {
      lastFrameRef.current = null;
      return;
    }

    let rafId = 0;
    const tick = (now: number) => {
      if (lastFrameRef.current === null) {
        lastFrameRef.current = now;
      }
      const delta = now - lastFrameRef.current;
      lastFrameRef.current = now;
      elapsedRef.current += delta;

      if (elapsedRef.current >= SCENE_DURATION_MS) {
        elapsedRef.current = 0;
        setProgress(0);
        setActiveIndex((prev) => (prev + 1) % FEATURES.length);
      } else {
        setProgress(elapsedRef.current / SCENE_DURATION_MS);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [inView, hovered, activeIndex]);

  const feature = FEATURES[activeIndex]!;
  const step: StepIndex =
    progress >= STEP_3_AT ? 2 : progress >= STEP_2_AT ? 1 : 0;

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const dx = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(dx) > 44) {
      goToIndex(dx < 0 ? activeIndex + 1 : activeIndex - 1);
    }
  };

  return (
    <section
      ref={sectionRef}
      aria-label={`See what you can do with ${APP_CONFIG.name}`}
      className="mb-16 border-t pt-14"
      style={{ borderColor: "var(--border)" }}
    >
      <div className="mb-8 text-center">
        <h2 className="font-display text-[30px] leading-tight font-bold text-[#121738] sm:text-[36px]">
          See what you can do with {APP_CONFIG.name}
        </h2>
        <p
          className="mx-auto mt-2 max-w-[560px] text-[15px]"
          style={{ color: "var(--text-muted)" }}
        >
          Watch every real PocketCap flow act itself out — hover to pause, or
          click any feature below to jump straight in.
        </p>
      </div>

      {/* One large, clean, rounded-3xl interactive demo card */}
      <div
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="mx-auto overflow-hidden rounded-3xl border border-[#d8dceb] bg-[#f8f9fc] p-3.5 shadow-[0_20px_50px_rgba(18,23,56,0.08)] sm:p-8"
      >
        {/* Stage + Right Live Panel */}
        <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-[1.45fr_0.95fr]">
          {/* Left/Center Main Interactive Stage */}
          <div className="relative flex min-h-[300px] flex-col justify-between overflow-hidden rounded-2xl border border-[#e3e6f2] bg-[#f3f5fa] p-3.5 sm:min-h-[330px] sm:p-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={feature.id}
                initial={{ opacity: 0, x: 18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -18 }}
                transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-1 flex-col"
              >
                <MainStageScene featureId={feature.id} step={step} />
              </motion.div>
            </AnimatePresence>

            {/* Centered floating morphing pill + ripple rings */}
            <div className="mt-4 flex flex-col items-center gap-2 pt-2 sm:mt-5">
              <FloatingStatusPill
                step={step}
                pills={feature.pills}
                step1Alert={feature.step1Alert}
              />
              <p className="text-center text-[12px] text-[#565d7d]">
                {feature.caption}
              </p>
            </div>
          </div>

          {/* Right Live Telemetry Panel */}
          <LiveTelemetryPanel featureId={feature.id} step={step} />
        </div>

        {/* Bottom Feature Tabs (horizontally scrollable on mobile) */}
        <div
          role="tablist"
          aria-label="PocketCap features"
          className="mt-5 flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] sm:mt-6 [&::-webkit-scrollbar]:hidden"
        >
          {FEATURES.map((item, idx) => {
            const Icon = item.icon;
            const active = idx === activeIndex;
            return (
              <button
                key={item.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => goToIndex(idx)}
                className="relative flex min-h-[46px] shrink-0 items-center gap-2 overflow-hidden rounded-full border px-4 py-2 text-[13px] font-semibold transition-colors sm:flex-1 sm:justify-center"
                style={{
                  background: active ? "#121738" : "#ffffff",
                  borderColor: active ? "#121738" : "#d8dceb",
                  color: active ? "#ffffff" : "#565d7d",
                }}
              >
                <Icon className="relative z-10 h-4 w-4 shrink-0" />
                <span className="relative z-10 whitespace-nowrap">
                  {item.label}
                </span>

                {/* Thin live progress bar on the active tab */}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-0 h-[3px] bg-[#f5b32e]"
                    style={{ width: `${Math.min(100, progress * 100)}%` }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
