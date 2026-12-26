import { describe, expect, it } from "vitest";
import { classifySimulationEvents } from "@/lib/x402/vendor/stellar-x402-policies/classify";

const USDC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const POLICY = "CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5";
const OTHER = "CAZ2WFUDXGX265LOEARFEOYYUL6F4BYWXZLGUAWZNJY3MRFPNLSZVS4S";
const PAYER = "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM";
const MERCHANT = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

const baseContext = {
  asset: USDC,
  from: PAYER,
  to: MERCHANT,
  amount: 500_000n,
  policyContracts: new Set([POLICY]),
};

describe("Policy-aware x402 facilitator event classification", () => {
  it("accepts one exact USDC transfer plus a non-balance-moving policy event", () => {
    const summary = classifySimulationEvents(
      [
        {
          type: "contract",
          contractId: POLICY,
          topics: ["spend_recorded", PAYER],
          data: 500_000n,
        },
        {
          type: "contract",
          contractId: USDC,
          topics: ["transfer", PAYER, MERCHANT],
          data: 500_000n,
        },
      ],
      baseContext,
    );

    expect(summary.rejected).toHaveLength(0);
    expect(summary.transferIndexes).toEqual([1]);
    expect(summary.allowedPolicyIndexes).toEqual([0]);
  });

  it("rejects extra/mismatched USDC transfer", () => {
    const summary = classifySimulationEvents(
      [
        {
          type: "contract",
          contractId: USDC,
          topics: ["transfer", PAYER, MERCHANT],
          data: 500_000n,
        },
        {
          type: "contract",
          contractId: USDC,
          topics: ["transfer", PAYER, "GBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBQ7S"],
          data: 100n,
        },
      ],
      baseContext,
    );

    expect(summary.rejected.length).toBeGreaterThan(0);
    expect(summary.rejected[0]?.reason).toBe("transfer_mismatch_to");
  });

  it("rejects approve, mint, burn, and clawback even from an allowlisted policy contract", () => {
    for (const forbidden of ["approve", "mint", "burn", "clawback", "set_authorized"]) {
      const summary = classifySimulationEvents(
        [
          {
            type: "contract",
            contractId: POLICY,
            topics: [forbidden, PAYER],
            data: 1n,
          },
          {
            type: "contract",
            contractId: USDC,
            topics: ["transfer", PAYER, MERCHANT],
            data: 500_000n,
          },
        ],
        baseContext,
      );

      expect(summary.rejected).toHaveLength(1);
      expect(summary.rejected[0]?.reason).toBe("balance_moving_topic");
    }
  });

  it("rejects events from non-allowlisted contracts", () => {
    const summary = classifySimulationEvents(
      [
        {
          type: "contract",
          contractId: OTHER,
          topics: ["some_event"],
          data: null,
        },
        {
          type: "contract",
          contractId: USDC,
          topics: ["transfer", PAYER, MERCHANT],
          data: 500_000n,
        },
      ],
      baseContext,
    );

    expect(summary.rejected).toHaveLength(1);
    expect(summary.rejected[0]?.reason).toBe("emitter_not_allowlisted");
  });

  it("rejects wrong transfer amount", () => {
    const summary = classifySimulationEvents(
      [
        {
          type: "contract",
          contractId: USDC,
          topics: ["transfer", PAYER, MERCHANT],
          data: 500_001n,
        },
      ],
      baseContext,
    );

    expect(summary.rejected).toHaveLength(1);
    expect(summary.rejected[0]?.reason).toBe("transfer_mismatch_amount");
  });
});
