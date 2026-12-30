import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { GuardrailsCard } from "@/components/wallet/guardrails-card";
import { DEMO_SERVICES, getServiceById } from "@/lib/config";
import { POST as guardrailsPost } from "@/app/api/wallet/guardrails/route";
import type { AgentAllowanceStatus } from "@/lib/wallet/types";

const ACTIVE_ALLOWANCE: AgentAllowanceStatus = {
  enabled: true,
  ruleId: 1,
  ruleName: "pocketcap-agent",
  agentPublicKey: "GD6BXJTNTVPZ77XDNHCD3QCBSATEGMW5GBNSZREEV2RAFX4VJRA6UZ4S",
  limitBaseUnits: "50000000",
  spentInWindowBaseUnits: "5000000",
  remainingBaseUnits: "45000000",
  windowLedgers: 17_280,
  validUntilLedger: 6_628_044,
  currentLedger: 6_507_226,
  expired: false,
};

describe("Live Stellar x402 services & Security Guardrails Tester", () => {
  it("exposes all 3 live Stellar data services under stable allowlisted IDs", () => {
    expect(DEMO_SERVICES).toHaveLength(3);
    expect(getServiceById("weather")?.name).toBe("Stellar Network Pulse");
    expect(getServiceById("market-brief")?.name).toBe("Live SDEX Brief");
    expect(getServiceById("premium-report")?.name).toBe(
      "Smart Wallet Security Audit",
    );
  });

  it("renders GuardrailsCard across unverified, inactive, and active states", () => {
    const unverifiedHtml = renderToStaticMarkup(
      React.createElement(GuardrailsCard, {
        allowance: ACTIVE_ALLOWANCE,
        sessionVerified: false,
        onVerifySession: () => {},
      }),
    );
    expect(unverifiedHtml).toContain("Security guardrails");
    expect(unverifiedHtml).toContain("Verify passkey");

    const inactiveHtml = renderToStaticMarkup(
      React.createElement(GuardrailsCard, {
        allowance: { ...ACTIVE_ALLOWANCE, enabled: false, ruleId: null },
        sessionVerified: true,
        onVerifySession: () => {},
      }),
    );
    expect(inactiveHtml).toContain("Set a daily limit above");
    expect(inactiveHtml).toContain("disabled");

    const activeHtml = renderToStaticMarkup(
      React.createElement(GuardrailsCard, {
        allowance: ACTIVE_ALLOWANCE,
        sessionVerified: true,
        onVerifySession: () => {},
      }),
    );
    expect(activeHtml).toContain("Test guardrails live");
    expect(activeHtml).not.toContain("context rule");
    expect(activeHtml).not.toContain("XDR");
  });

  it("requires an authenticated owner session on POST /api/wallet/guardrails", async () => {
    const req = new Request("http://localhost:3000/api/wallet/guardrails", {
      method: "POST",
    });
    const res = await guardrailsPost(req);
    expect(res.status).toBe(401);
  });
});
