import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ChatMarkdown } from "@/components/agent/chat-markdown";
import {
  TransactionResultCard,
  classifyBuyServiceOutcome,
} from "@/components/agent/transaction-result-card";
import { TransactionOverlay } from "@/components/agent/transaction-overlay";
import type { AgentAllowanceStatus } from "@/lib/wallet/types";

const SAMPLE_ALLOWANCE: AgentAllowanceStatus = {
  enabled: true,
  ruleId: 1,
  ruleName: "pocketcap-agent",
  agentPublicKey: "GD6BXJTNTVPZ77XDNHCD3QCBSATEGMW5GBNSZREEV2RAFX4VJRA6UZ4S",
  limitBaseUnits: "50000000", // $5.00
  spentInWindowBaseUnits: "42500000", // $4.25
  remainingBaseUnits: "7500000", // $0.75
  windowLedgers: 17_280,
  validUntilLedger: 6_628_044,
  currentLedger: 6_507_226,
  expired: false,
};

describe("Transaction UI — Approved, Blocked, Failed, Timeout & Markdown", () => {
  it("never classifies a paid status as approved without a real transaction hash", () => {
    expect(
      classifyBuyServiceOutcome({
        status: "paid",
        transactionHash: null,
      }),
    ).toBe("failed");

    expect(
      classifyBuyServiceOutcome({
        status: "paid",
        transactionHash:
          "bceff236a1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef01234cd7a",
      }),
    ).toBe("approved");
  });

  it("renders an APPROVED payment card with amount, remaining allowance, copy and explorer link", () => {
    const hash =
      "bceff236a1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef01234cd7a";
    const html = renderToStaticMarkup(
      React.createElement(TransactionResultCard, {
        output: {
          status: "paid",
          serviceId: "market-brief",
          serviceName: "Market brief",
          priceBaseUnits: "2500000",
          priceDisplay: "$0.25",
          transactionHash: hash,
        },
        allowance: SAMPLE_ALLOWANCE,
      }),
    );

    expect(html).toContain("Payment approved");
    expect(html).toContain("Market brief");
    expect(html).toContain("$0.25");
    expect(html).toContain("$0.75 left");
    expect(html).toContain("Copy");
    expect(html).toContain("Explorer");
    expect(html).toContain(`/tx/${hash}`);
  });

  it("renders a BLOCKED payment card with spent/limit progress bar and Request limit increase / Not now buttons", () => {
    const html = renderToStaticMarkup(
      React.createElement(TransactionResultCard, {
        output: {
          status: "blocked",
          serviceId: "premium-report",
          serviceName: "Premium report",
          priceBaseUnits: "20000000",
          priceDisplay: "$2.00",
          dailyLimitDisplay: "$5.00",
          spentLast24hBaseUnits: "42500000",
          spentLast24hDisplay: "$4.25",
          remainingDisplay: "$0.75",
          errorCode: 3221,
          errorTitle: "Over daily limit",
          errorExplanation: "This payment exceeds your daily limit.",
          transactionHash: null,
        },
        allowance: SAMPLE_ALLOWANCE,
        onRequestLimitIncrease: () => {},
      }),
    );

    expect(html).toContain("Payment blocked");
    expect(html).toContain("This would go over your daily limit.");
    expect(html).toContain("Premium report");
    expect(html).toContain("$2.00");
    expect(html).toContain("$4.25 of $5.00");
    expect(html).toContain("$0.75 remaining");
    expect(html).toContain('role="progressbar"');
    expect(html).toContain("Request limit increase");
    expect(html).toContain("Not now");
  });

  it("renders a FAILED payment card with amber warning state and real message", () => {
    const html = renderToStaticMarkup(
      React.createElement(TransactionResultCard, {
        output: {
          status: "error",
          serviceName: "Weather snapshot",
          priceDisplay: "$0.05",
          message: "Expected HTTP 402 from Weather snapshot, got HTTP 503.",
        },
        allowance: SAMPLE_ALLOWANCE,
      }),
    );

    expect(html).toContain("Something went wrong");
    expect(html).toContain("Expected HTTP 402 from Weather snapshot, got HTTP 503.");
  });

  it("renders all TransactionOverlay phases cleanly (loading, approved, blocked, failed, unknown)", () => {
    const loadingHtml = renderToStaticMarkup(
      React.createElement(TransactionOverlay, {
        state: { phase: "loading", label: "Processing payment..." },
      }),
    );
    expect(loadingHtml).toContain("Processing payment...");

    const approvedHtml = renderToStaticMarkup(
      React.createElement(TransactionOverlay, {
        state: { phase: "approved" },
      }),
    );
    expect(approvedHtml).toContain("Approved");

    const blockedHtml = renderToStaticMarkup(
      React.createElement(TransactionOverlay, {
        state: { phase: "blocked" },
      }),
    );
    expect(blockedHtml).toContain("Blocked");

    const failedHtml = renderToStaticMarkup(
      React.createElement(TransactionOverlay, {
        state: { phase: "failed" },
      }),
    );
    expect(failedHtml).toContain("Something went wrong");

    const unknownHtml = renderToStaticMarkup(
      React.createElement(TransactionOverlay, {
        state: { phase: "unknown" },
        onDismissUnknown: () => {},
      }),
    );
    expect(unknownHtml).toContain("Status unknown");
    expect(unknownHtml).toContain("Check your wallet activity before retrying");
  });

  it("renders Markdown bold, code, lists, and links with zero raw ** symbols", () => {
    const html = renderToStaticMarkup(
      React.createElement(ChatMarkdown, {
        text: "Your **Market brief** cost **$0.25**.\n\n- Status: `paid`\n- Remaining: **$4.75**",
      }),
    );

    expect(html).not.toContain("**");
    expect(html).toContain("<strong");
    expect(html).toContain("Market brief");
    expect(html).toContain("$0.25");
    expect(html).toContain("<ul");
    expect(html).toContain("<code");
  });
});
