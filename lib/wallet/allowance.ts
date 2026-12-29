import {
  Address,
  BASE_FEE,
  Contract,
  Keypair,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { APP_CONFIG, STELLAR_CONFIG } from "@/lib/config";
import { createRpcServer } from "@/lib/stellar/rpc";
import type { AgentAllowanceStatus } from "@/lib/wallet/types";

interface RawSpendingEntry {
  amount: bigint | number | string;
  ledger_sequence: number;
}

interface RawSpendingLimitData {
  spending_limit: bigint | number | string;
  period_ledgers: number;
  spending_history?: RawSpendingEntry[];
  cached_total_spent?: bigint | number | string;
}

interface RawContextRule {
  id: number;
  name: string;
  context_type: unknown;
  valid_until?: number | null;
  signers?: unknown[];
  policies?: string[];
}

function toBigInt(value: unknown): bigint {
  if (typeof value === "bigint") return value;
  if (typeof value === "number") return BigInt(Math.trunc(value));
  if (typeof value === "string" && /^-?\d+$/.test(value)) return BigInt(value);
  return 0n;
}

function dummySource() {
  const kp = Keypair.random();
  return {
    accountId: () => kp.publicKey(),
    sequenceNumber: () => "0",
    incrementSequenceNumber: () => {},
  };
}

async function simulateRead(
  server: rpc.Server,
  contractId: string,
  method: string,
  args: xdr.ScVal[],
): Promise<unknown | null> {
  const contract = new Contract(contractId);
  const tx = new TransactionBuilder(dummySource(), {
    fee: BASE_FEE,
    networkPassphrase: STELLAR_CONFIG.networkPassphrase,
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(30)
    .build();

  const sim = await server.simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(sim) || !sim.result?.retval) {
    return null;
  }
  return scValToNative(sim.result.retval);
}

/**
 * Reads all active context rules for a smart account, scanning up to `count`
 * (not stopping at the SDK's 0..8 fallback limit so repeated add/revoke tests work).
 */
export async function listSmartAccountRules(
  walletAddress: string,
  server = createRpcServer(),
): Promise<RawContextRule[]> {
  const countRaw = await simulateRead(
    server,
    walletAddress,
    "get_context_rules_count",
    [],
  );
  const totalCount =
    typeof countRaw === "number"
      ? countRaw
      : typeof countRaw === "bigint"
        ? Number(countRaw)
        : 0;

  if (totalCount <= 0) return [];

  const rules: RawContextRule[] = [];
  const cap = Math.min(totalCount, 128);
  const ids = Array.from({ length: cap }, (_, i) => i);

  // Query from newest downward in small batches so revoked older rules don't slow us down
  for (let i = ids.length - 1; i >= 0; i -= 8) {
    const chunk = ids.slice(Math.max(0, i - 7), i + 1).reverse();
    const results = await Promise.all(
      chunk.map((ruleId) =>
        simulateRead(server, walletAddress, "get_context_rule", [
          nativeToScVal(ruleId, { type: "u32" }),
        ]).catch(() => null),
      ),
    );
    for (const r of results) {
      if (r && typeof r === "object" && "id" in r) {
        rules.push(r as RawContextRule);
      }
    }
  }

  return rules;
}

/**
 * Reads the real on-chain spending limit & rolling 24-hour spent amount for the
 * wallet's `pocketcap-agent` rule.
 * Filters `spending_history` strictly to entries within `[currentLedger - periodLedgers, currentLedger]`.
 */
export async function readAgentAllowanceOnChain(
  walletAddress: string,
  server = createRpcServer(),
): Promise<AgentAllowanceStatus> {
  const latest = await server.getLatestLedger();
  const currentLedger = latest.sequence;

  const empty: AgentAllowanceStatus = {
    enabled: false,
    ruleId: null,
    ruleName: null,
    agentPublicKey: null,
    limitBaseUnits: "0",
    spentInWindowBaseUnits: "0",
    remainingBaseUnits: "0",
    windowLedgers: APP_CONFIG.rollingWindowLedgers,
    validUntilLedger: null,
    currentLedger,
    expired: false,
  };

  let rules: RawContextRule[];
  try {
    rules = await listSmartAccountRules(walletAddress, server);
  } catch {
    return empty;
  }

  const agentRule = rules.find(
    (rule) =>
      rule.name === APP_CONFIG.agentRuleName &&
      Array.isArray(rule.policies) &&
      rule.policies.includes(STELLAR_CONFIG.spendingLimitPolicyAddress),
  );

  if (!agentRule) {
    return empty;
  }

  const validUntilLedger =
    typeof agentRule.valid_until === "number" ? agentRule.valid_until : null;
  const expired = validUntilLedger !== null && validUntilLedger <= currentLedger;

  // Read policy state directly from the spending_limit policy contract
  // Contract signature: get_spending_limit_data(context_rule_id: u32, smart_account: Address)
  const policyRaw = (await simulateRead(
    server,
    STELLAR_CONFIG.spendingLimitPolicyAddress,
    "get_spending_limit_data",
    [
      nativeToScVal(agentRule.id, { type: "u32" }),
      new Address(walletAddress).toScVal(),
    ],
  )) as RawSpendingLimitData | null;

  if (!policyRaw) {
    return {
      ...empty,
      enabled: true,
      ruleId: agentRule.id,
      ruleName: agentRule.name,
      validUntilLedger,
      expired,
    };
  }

  const limitBaseUnits = toBigInt(policyRaw.spending_limit);
  const periodLedgers =
    typeof policyRaw.period_ledgers === "number" && policyRaw.period_ledgers > 0
      ? policyRaw.period_ledgers
      : APP_CONFIG.rollingWindowLedgers;
  const windowStart = Math.max(0, currentLedger - periodLedgers);

  const history = Array.isArray(policyRaw.spending_history)
    ? policyRaw.spending_history
    : [];

  let spentInWindow = 0n;
  for (const entry of history) {
    const seq = Number(entry.ledger_sequence);
    if (Number.isFinite(seq) && seq >= windowStart) {
      spentInWindow += toBigInt(entry.amount);
    }
  }

  const remaining = limitBaseUnits > spentInWindow ? limitBaseUnits - spentInWindow : 0n;

  return {
    enabled: true,
    ruleId: agentRule.id,
    ruleName: agentRule.name,
    agentPublicKey: null,
    limitBaseUnits: limitBaseUnits.toString(),
    spentInWindowBaseUnits: spentInWindow.toString(),
    remainingBaseUnits: remaining.toString(),
    windowLedgers: periodLedgers,
    validUntilLedger,
    currentLedger,
    expired,
  };
}

/**
 * Extracts raw secp256r1 uncompressed public keys (65 bytes) from the wallet's
 * Default rule so the server can cryptographically verify passkey login signatures.
 */
export async function getDefaultRulePasskeySigners(
  walletAddress: string,
  server = createRpcServer(),
): Promise<Array<{ publicKey: Buffer; credentialId: Buffer; credentialIdBase64Url: string }>> {
  const defaultRule = (await simulateRead(
    server,
    walletAddress,
    "get_context_rule",
    [nativeToScVal(0, { type: "u32" })],
  )) as RawContextRule | null;

  if (!defaultRule || !Array.isArray(defaultRule.signers)) {
    return [];
  }

  const result: Array<{ publicKey: Buffer; credentialId: Buffer; credentialIdBase64Url: string }> = [];
  for (const signer of defaultRule.signers) {
    let verifier: string | null = null;
    let rawKeyData: Uint8Array | null = null;

    if (Array.isArray(signer) && signer[0] === "External") {
      verifier = typeof signer[1] === "string" ? signer[1] : null;
      if (ArrayBuffer.isView(signer[2])) {
        rawKeyData = new Uint8Array(
          signer[2].buffer,
          signer[2].byteOffset,
          signer[2].byteLength,
        );
      }
    } else if (
      signer &&
      typeof signer === "object" &&
      "tag" in signer &&
      (signer as { tag?: string }).tag === "External" &&
      "values" in signer &&
      Array.isArray((signer as { values?: unknown[] }).values)
    ) {
      const vals = (signer as { values: unknown[] }).values;
      verifier = typeof vals[0] === "string" ? vals[0] : null;
      if (ArrayBuffer.isView(vals[1])) {
        rawKeyData = new Uint8Array(
          vals[1].buffer,
          vals[1].byteOffset,
          vals[1].byteLength,
        );
      }
    }

    if (
      verifier === STELLAR_CONFIG.webauthnVerifierAddress &&
      rawKeyData &&
      rawKeyData.length > 65
    ) {
      const buf = Buffer.from(rawKeyData);
      const credBuf = buf.subarray(65);
      result.push({
        publicKey: buf.subarray(0, 65),
        credentialId: credBuf,
        credentialIdBase64Url: credBuf.toString("base64url"),
      });
    }
  }
  return result;
}
