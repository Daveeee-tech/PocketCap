"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Plus } from "lucide-react";
import { APP_CONFIG } from "@/lib/config";

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

/**
 * Primary homepage FAQs — ordered from the biggest user concern first.
 * Edit questions and answers here anytime.
 */
export const PRIMARY_FAQS: readonly FaqItem[] = [
  {
    id: "safety-steal",
    question: `Is ${APP_CONFIG.name} safe? Can the AI agent steal my money?`,
    answer: `The AI agent never receives your passkey or main wallet key. It only gets a separate restricted key that can interact solely with the USDC token contract under a hard spending limit. It cannot move other assets, approve outside spenders, or change its own permissions.`,
  },
  {
    id: "daily-limit-enforcement",
    question: "What stops the agent from spending over my daily limit?",
    answer:
      "Your Stellar smart wallet enforces the limit directly on-chain over a rolling 24-hour window (about 17,280 ledgers, not a midnight reset). If the agent tries to pay more than what is left, the smart account itself rejects the transaction (error 3221) before any USDC moves.",
  },
  {
    id: "human-approval",
    question: "When will it ask me to approve a purchase?",
    answer:
      "Routine buys inside your remaining 24-hour allowance settle automatically. Whenever an item costs more than what is left, the wallet blocks it and shows an approval card with the current limit, new limit, and reason. Only your passkey can approve raising the cap so the agent can retry.",
  },
  {
    id: "revoke-instantly",
    question: "How do I stop or revoke the agent if something goes wrong?",
    answer:
      "Open the Agent tab and click Revoke with your passkey. Revoking removes the entire agent rule on-chain in one step — the spending limit is never detached while leaving the key active — so any future agent payment fails immediately. You can also set a 7-day automatic expiry.",
  },
  {
    id: "passkey-device-loss",
    question: "Do I need a seed phrase, and what happens if I lose my device?",
    answer: `There is no seed phrase to write down — ${APP_CONFIG.name} uses your device passkey (Face ID, Touch ID, or device PIN) to control your smart wallet. Your passkey is tied to this site domain and your passkey manager (like iCloud Keychain or Google Password Manager). Because ${APP_CONFIG.name} does not store a backup key or separate recovery flow yet, losing access to all synced passkeys means you cannot sign back in to that wallet.`,
  },
  {
    id: "fees-and-currency",
    question: `Does ${APP_CONFIG.name} charge fees, and what currency does it use?`,
    answer: `${APP_CONFIG.name} does not charge platform fees and uses USDC on Stellar Testnet (free test USDC, not real money). Our relay sponsors wallet creation and passkey calls, and our facilitator pays the Stellar network fees for agent x402 payments.`,
  },
  {
    id: "x402-and-services",
    question: "What can the agent actually pay for, and what is x402?",
    answer:
      "The agent can only pay allowlisted pay-per-call services — currently a weather snapshot ($0.05), market brief ($0.25), and premium report ($2.00) — and cannot send free-form transfers to arbitrary URLs. x402 is a web payment standard where an API replies with HTTP 402 and a price, your agent pays in USDC inside your cap, and the API unlocks the data once settled.",
  },
];

/**
 * Additional FAQs revealed in-place when clicking "More FAQs".
 */
export const EXTRA_FAQS: readonly FaqItem[] = [
  {
    id: "testnet-and-setup",
    question: `Is ${APP_CONFIG.name} on mainnet or testnet, and do I need to code?`,
    answer: `${APP_CONFIG.name} runs on Stellar Testnet only (no real money). You do not need to write any code — setup takes under a minute: create a wallet with your passkey, claim free test USDC in Receive, pick a daily limit, and chat with the agent.`,
  },
  {
    id: "failed-payment-withdraw",
    question: "What if a payment fails, and can I withdraw my USDC anytime?",
    answer:
      "If a payment is blocked by your spending limit during simulation, no USDC leaves your wallet and no fake hash is shown. You keep full owner control through your passkey and can send your remaining USDC out to any Stellar address (with a USDC trustline for standard G... accounts) at any time.",
  },
  {
    id: "vs-normal-wallet",
    question: `How is ${APP_CONFIG.name} different from giving an agent my normal wallet key?`,
    answer: `Sharing a normal private key lets an agent spend your entire balance or transfer funds anywhere with no ceiling. ${APP_CONFIG.name} keeps ownership locked to your passkey while giving the agent only a hard, on-chain 24-hour USDC allowance you can adjust or revoke anytime.`,
  },
];

export function FaqSection() {
  const [openId, setOpenId] = useState<string | null>(null);
  const [showMore, setShowMore] = useState(false);

  const visibleFaqs = showMore
    ? [...PRIMARY_FAQS, ...EXTRA_FAQS]
    : PRIMARY_FAQS;

  const toggleItem = (id: string) => {
    setOpenId((prev) => (prev === id ? null : id));
  };

  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="mb-14 border-t pt-16"
      style={{ borderColor: "var(--border)" }}
    >
      <div className="grid grid-cols-1 items-start gap-10 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)] lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] lg:gap-20">
        {/* Left column: sticky/top-aligned heading + dark pill button */}
        <div className="md:sticky md:top-24">
          <h2
            id="faq-heading"
            className="font-display text-[40px] leading-[1.08] font-medium tracking-[-0.025em] text-[#121738] sm:text-[46px]"
          >
            Frequently asked
            <br />
            questions
          </h2>

          <div className="mt-6">
            <button
              type="button"
              aria-expanded={showMore}
              onClick={() => setShowMore((prev) => !prev)}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full bg-[#121738] px-5 py-2.5 text-[14px] font-medium text-white transition-all duration-200 hover:bg-[#24367f] active:scale-[0.98]"
            >
              {showMore ? "Show fewer FAQs" : "More FAQs"}
            </button>
          </div>
        </div>

        {/* Right column: single-open accordion cards */}
        <div className="flex flex-col gap-2.5">
          {visibleFaqs.map((item) => {
            const isOpen = openId === item.id;
            const panelId = `faq-panel-${item.id}`;
            return (
              <div
                key={item.id}
                className="overflow-hidden rounded-2xl border transition-colors duration-200"
                style={{
                  borderColor: isOpen
                    ? "rgba(36, 54, 127, 0.28)"
                    : "rgba(18, 23, 56, 0.08)",
                  background: isOpen ? "#ffffff" : "#f7f8fc",
                }}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => toggleItem(item.id)}
                  className="flex min-h-[58px] w-full cursor-pointer items-center gap-3.5 px-5 py-4 text-left transition-colors hover:bg-white/70"
                >
                  <Plus
                    aria-hidden="true"
                    className={`h-4 w-4 shrink-0 text-[#121738] transition-transform duration-300 ease-out ${
                      isOpen ? "rotate-45 text-[#24367f]" : "rotate-0"
                    }`}
                  />
                  <span className="text-[15px] leading-snug font-medium text-[#121738] sm:text-[16px]">
                    {item.question}
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      id={panelId}
                      role="region"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{
                        duration: 0.28,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="overflow-hidden"
                    >
                      <div className="px-4 pb-4.5 text-[14px] leading-relaxed text-[#565d7d] sm:pr-5 sm:pl-[50px]">
                        {item.answer}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
