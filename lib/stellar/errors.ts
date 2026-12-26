/**
 * Plain-English decoding for OpenZeppelin stellar-accounts & spending-limit
 * policy contract errors.
 */

export interface DecodedContractError {
  code: number | null;
  kind:
    | "spending_limit_exceeded"
    | "function_not_allowed"
    | "only_call_contract_allowed"
    | "auth_failed"
    | "expired_rule"
    | "unknown";
  title: string;
  explanation: string;
  suggestedAction: string;
}

const CONTRACT_ERROR_REGEX = /Error\(Contract,\s*#(\d+)\)/;

export function extractContractErrorCode(message: string): number | null {
  const match = CONTRACT_ERROR_REGEX.exec(message);
  if (match?.[1]) {
    return Number.parseInt(match[1], 10);
  }
  if (/\b3221\b/.test(message)) return 3221;
  if (/\b3223\b/.test(message)) return 3223;
  if (/\b3227\b/.test(message)) return 3227;
  return null;
}

export function decodeSmartAccountError(rawError: unknown): DecodedContractError {
  const message =
    rawError instanceof Error ? rawError.message : String(rawError ?? "");
  const code = extractContractErrorCode(message);

  if (code === 3221) {
    return {
      code,
      kind: "spending_limit_exceeded",
      title: "Blocked by daily limit",
      explanation:
        "This payment is higher than what is left in the agent's 24-hour rolling allowance.",
      suggestedAction:
        "Ask the owner to raise the daily limit with a passkey, or skip this purchase.",
    };
  }

  if (code === 3223) {
    return {
      code,
      kind: "function_not_allowed",
      title: "Blocked by wallet rule",
      explanation:
        "The agent key can only send USDC transfers. Other actions like approvals are blocked on-chain.",
      suggestedAction:
        "Only USDC purchases within the daily limit are permitted for the agent.",
    };
  }

  if (code === 3227) {
    return {
      code,
      kind: "only_call_contract_allowed",
      title: "Invalid spending rule target",
      explanation:
        "The spending limit policy can only be attached to a token contract rule.",
      suggestedAction:
        "Attach the spending limit to the USDC contract rule only.",
    };
  }

  if (/expired|valid_until/i.test(message)) {
    return {
      code,
      kind: "expired_rule",
      title: "Agent key expired",
      explanation:
        "The agent key's access window has ended, so the smart account rejected this signature.",
      suggestedAction:
        "Ask the owner to add a new agent key with a fresh expiry.",
    };
  }

  if (/InvalidAction|Unauthenticated|__check_auth|not authorized|Error\(Auth/i.test(message)) {
    return {
      code,
      kind: "auth_failed",
      title: "Agent key not authorized",
      explanation:
        "The wallet rejected this signature. The agent key may have been revoked or does not have permission for this action.",
      suggestedAction:
        "Check the Agent tab to make sure an active agent key and daily limit are set.",
    };
  }

  return {
    code,
    kind: "unknown",
    title: "Transaction failed",
    explanation: message.slice(0, 260) || "The Stellar network rejected this request.",
    suggestedAction: "Try again, or inspect the full error details below.",
  };
}
