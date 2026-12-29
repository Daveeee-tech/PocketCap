"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertTriangle } from "lucide-react";

export type TransactionOverlayPhase =
  | "idle"
  | "loading"
  | "approved"
  | "blocked"
  | "failed"
  | "unknown";

export interface TransactionOverlayState {
  phase: TransactionOverlayPhase;
  label?: string;
  sublabel?: string;
}

interface TransactionOverlayProps {
  state: TransactionOverlayState;
  onDismissUnknown?: () => void;
}

/**
 * Full-screen payment progress & result flash overlay.
 * - Blocks clicks and double-submissions while active.
 * - Transitions in the exact same central spot from spinner -> Approved / Blocked / Failed.
 * - Handles timeout ("unknown") cleanly so the spinner never runs forever.
 */
export function TransactionOverlay({
  state,
  onDismissUnknown,
}: TransactionOverlayProps) {
  const prefersReducedMotion = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const visible = state.phase !== "idle";

  useEffect(() => {
    setMounted(true);
  }, []);

  const content = (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="tx-overlay-backdrop"
          role="dialog"
          aria-modal="true"
          aria-live="assertive"
          aria-label={
            state.phase === "loading"
              ? "Processing payment"
              : state.phase === "approved"
                ? "Payment approved"
                : state.phase === "blocked"
                  ? "Payment blocked"
                  : state.phase === "unknown"
                    ? "Payment status unknown"
                    : "Something went wrong"
          }
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.01 : 0.22 }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#121738]/48 px-6 backdrop-blur-md"
        >
          <motion.div
            key={`tx-stage-${state.phase}`}
            initial={
              prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9 }
            }
            animate={{ opacity: 1, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.94 }
            }
            transition={{
              duration: prefersReducedMotion ? 0.01 : 0.26,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="flex w-full max-w-[320px] flex-col items-center rounded-[22px] border border-white/70 bg-white/95 px-7 py-8 text-center shadow-[0_24px_64px_rgba(18,23,56,0.28)]"
          >
            {/* Central visual slot */}
            <div className="relative mb-5 flex h-20 w-20 items-center justify-center">
              {state.phase === "loading" && (
                <>
                  {!prefersReducedMotion && (
                    <motion.span
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full border-2 border-[#24367f]/25"
                      animate={{ scale: [1, 1.32], opacity: [0.65, 0] }}
                      transition={{
                        duration: 1.4,
                        repeat: Infinity,
                        ease: "easeOut",
                      }}
                    />
                  )}
                  <span
                    aria-hidden="true"
                    className="h-16 w-16 animate-spin rounded-full border-[4px] border-[#24367f]/18 border-t-[#24367f]"
                  />
                </>
              )}

              {state.phase === "approved" && (
                <>
                  {!prefersReducedMotion && (
                    <motion.span
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full bg-[#0e7a5a]/20"
                      initial={{ scale: 0.8, opacity: 0.8 }}
                      animate={{ scale: 1.42, opacity: 0 }}
                      transition={{ duration: 0.75, ease: "easeOut" }}
                    />
                  )}
                  <motion.div
                    initial={prefersReducedMotion ? false : { scale: 0.6 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", stiffness: 360, damping: 22 }}
                    className="flex h-16 w-16 items-center justify-center rounded-full bg-[#0e7a5a] text-white shadow-[0_10px_26px_rgba(14,122,90,0.34)]"
                  >
                    <svg
                      viewBox="0 0 28 28"
                      className="h-8 w-8"
                      fill="none"
                      aria-hidden="true"
                    >
                      <motion.path
                        d="M6.5 14.5L11.5 19.5L21.5 9.5"
                        stroke="currentColor"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        initial={{ pathLength: prefersReducedMotion ? 1 : 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 0.36, delay: 0.08, ease: "easeOut" }}
                      />
                    </svg>
                  </motion.div>
                </>
              )}

              {state.phase === "blocked" && (
                <>
                  {!prefersReducedMotion && (
                    <motion.span
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full bg-[#be342a]/20"
                      initial={{ scale: 0.8, opacity: 0.8 }}
                      animate={{ scale: 1.4, opacity: 0 }}
                      transition={{ duration: 0.75, ease: "easeOut" }}
                    />
                  )}
                  <motion.div
                    initial={prefersReducedMotion ? false : { scale: 0.6 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", stiffness: 360, damping: 22 }}
                    className="flex h-16 w-16 items-center justify-center rounded-full bg-[#be342a] text-white shadow-[0_10px_26px_rgba(190,52,42,0.34)]"
                  >
                    <svg
                      viewBox="0 0 28 28"
                      className="h-8 w-8"
                      fill="none"
                      aria-hidden="true"
                    >
                      <motion.path
                        d="M8.5 8.5L19.5 19.5"
                        stroke="currentColor"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                        initial={{ pathLength: prefersReducedMotion ? 1 : 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 0.24, delay: 0.06, ease: "easeOut" }}
                      />
                      <motion.path
                        d="M19.5 8.5L8.5 19.5"
                        stroke="currentColor"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                        initial={{ pathLength: prefersReducedMotion ? 1 : 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 0.24, delay: 0.16, ease: "easeOut" }}
                      />
                    </svg>
                  </motion.div>
                </>
              )}

              {(state.phase === "failed" || state.phase === "unknown") && (
                <motion.div
                  initial={prefersReducedMotion ? false : { scale: 0.6 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 340, damping: 22 }}
                  className="flex h-16 w-16 items-center justify-center rounded-full bg-[#d97706] text-white shadow-[0_10px_26px_rgba(217,119,6,0.32)]"
                >
                  <AlertTriangle className="h-8 w-8" aria-hidden="true" />
                </motion.div>
              )}
            </div>

            {/* Title */}
            <div className="font-display text-[22px] font-bold text-[#121738]">
              {state.phase === "loading" && (state.label || "Processing payment...")}
              {state.phase === "approved" && "Approved"}
              {state.phase === "blocked" && "Blocked"}
              {state.phase === "failed" && "Something went wrong"}
              {state.phase === "unknown" && "Status unknown"}
            </div>

            {/* Subtitle */}
            <p className="mt-1.5 text-[14px] leading-snug text-[#565d7d]">
              {state.sublabel ||
                (state.phase === "loading"
                  ? "Checking your daily limit and settling on Stellar Testnet."
                  : state.phase === "approved"
                    ? "Payment confirmed on Stellar Testnet."
                    : state.phase === "blocked"
                      ? "Stopped by your smart wallet before any USDC moved."
                      : state.phase === "unknown"
                        ? "This is taking longer than expected. Check your wallet activity before retrying."
                        : "The payment could not be completed.")}
            </p>

            {state.phase === "unknown" && onDismissUnknown && (
              <button
                type="button"
                onClick={onDismissUnknown}
                className="btn-glass btn-glass-primary mt-5 w-full text-[14px]"
              >
                Check wallet activity
              </button>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (mounted && typeof document !== "undefined") {
    return createPortal(content, document.body);
  }
  return content;
}
