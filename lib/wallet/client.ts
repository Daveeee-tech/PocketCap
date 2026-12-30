"use client";

import { Keypair, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import {
  IndexedDBStorage,
  SmartAccountKit,
  createCallContractContext,
  createEd25519Signer,
} from "smart-account-kit";
import { APP_CONFIG, STELLAR_CONFIG } from "@/lib/config";
import { decodeSmartAccountError } from "@/lib/stellar/errors";

let kitInstance: SmartAccountKit | null = null;

export function isWebAuthnSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.PublicKeyCredential !== "undefined" &&
    typeof navigator !== "undefined" &&
    typeof navigator.credentials !== "undefined"
  );
}

export function getSmartAccountKit(): SmartAccountKit {
  if (kitInstance) return kitInstance;
  const relayerUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/relay`
      : "/api/relay";
  const indexerUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/indexer`
      : undefined;

  kitInstance = new SmartAccountKit({
    rpcUrl: STELLAR_CONFIG.rpcUrl,
    networkPassphrase: STELLAR_CONFIG.networkPassphrase,
    accountWasmHash: STELLAR_CONFIG.accountWasmHash,
    webauthnVerifierAddress: STELLAR_CONFIG.webauthnVerifierAddress,
    ed25519VerifierAddress: STELLAR_CONFIG.ed25519VerifierAddress,
    relayerUrl,
    indexerUrl,
    rpName: APP_CONFIG.name,
    storage: new IndexedDBStorage(),
  });
  return kitInstance;
}

function bufferToBase64Url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToUint8Array(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (str.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function formatPasskeyError(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error ?? "");
  if (/NotAllowedError|abort|cancel|denied/i.test(msg)) {
    return "Passkey prompt was cancelled. Try again whenever you are ready.";
  }
  if (/NotSupportedError|not supported/i.test(msg)) {
    return "This browser or preview tab does not support passkeys. Open PocketCap directly in Google Chrome, Safari, or Microsoft Edge on a device with biometrics or a security key.";
  }
  if (
    /Missing required server environment|SERVER_NOT_CONFIGURED|Relayer request failed with status 5\d\d/i.test(
      msg,
    )
  ) {
    return "PocketCap couldn't reach its Testnet sponsor service right now. Please try again in a moment.";
  }
  if (/Failed to fetch|NetworkError|fetch failed|TIMEOUT|timed out/i.test(msg)) {
    return "Network connection timed out while reaching Stellar Testnet. Check your connection and try again.";
  }
  if (/unverified birth provenance|schema-2 birth claim/i.test(msg)) {
    return "We couldn't verify this passkey's wallet record on Stellar Testnet yet. Try again in a few seconds, or create a fresh wallet for this site.";
  }
  if (/not found on-chain/i.test(msg)) {
    return "That passkey's smart wallet wasn't found on Stellar Testnet. Try creating a new wallet or picking a different passkey.";
  }
  return msg || "Something went wrong with your passkey. Please try again.";
}

/**
 * Verifies the signed-in owner against the server by signing a one-time challenge
 * with the wallet's passkey, which the server checks against the wallet's on-chain
 * Default rule before issuing an httpOnly session cookie.
 */
export async function establishVerifiedSession(
  walletAddress: string,
  credentialId?: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const chRes = await fetch("/api/auth/challenge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ walletAddress }),
    });
    const chData = (await chRes.json()) as {
      challenge?: string;
      challengeToken?: string;
      allowCredentialIds?: string[];
      error?: string;
    };
    if (!chRes.ok || !chData.challenge || !chData.challengeToken) {
      return { ok: false, error: chData.error ?? "Could not start passkey verification." };
    }

    const challengeBytes = base64UrlToUint8Array(chData.challenge);
    const onChainIds = chData.allowCredentialIds ?? [];
    const allowCredentials: PublicKeyCredentialDescriptor[] | undefined =
      onChainIds.length > 0
        ? onChainIds.map((id) => ({
            type: "public-key",
            id: base64UrlToUint8Array(id) as BufferSource,
          }))
        : undefined;

    // Pass rpId + exact on-chain allowCredentials so Windows Hello picks the exact
    // passkey registered on this wallet's Default rule (instead of an older localhost passkey).
    const assertion = (await navigator.credentials.get({
      publicKey: {
        challenge: challengeBytes as BufferSource,
        rpId: window.location.hostname,
        userVerification: "preferred",
        timeout: 60_000,
        ...(allowCredentials ? { allowCredentials } : {}),
      },
    })) as PublicKeyCredential | null;

    if (!assertion || !(assertion.response instanceof AuthenticatorAssertionResponse)) {
      return { ok: false, error: "Passkey verification was cancelled." };
    }

    const verifyRes = await fetch("/api/auth/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        challengeToken: chData.challengeToken,
        credentialId: bufferToBase64Url(assertion.rawId),
        authenticatorData: bufferToBase64Url(assertion.response.authenticatorData),
        clientDataJSON: bufferToBase64Url(assertion.response.clientDataJSON),
        signature: bufferToBase64Url(assertion.response.signature),
      }),
    });
    const verifyData = (await verifyRes.json()) as {
      authenticated?: boolean;
      error?: string;
    };
    if (!verifyRes.ok || !verifyData.authenticated) {
      return {
        ok: false,
        error: verifyData.error ?? "Server could not verify your passkey.",
      };
    }

    return { ok: true };
  } catch (error) {
    return { ok: false, error: formatPasskeyError(error) };
  }
}

export async function createPasskeyWallet(): Promise<{
  contractId: string;
  credentialId: string;
  sessionVerified: boolean;
  sessionWarning?: string;
}> {
  if (!isWebAuthnSupported()) {
    throw new Error(
      "Passkeys are not supported in this browser. Open PocketCap in a modern browser with passkey support.",
    );
  }
  const kit = getSmartAccountKit();
  const now = new Date();
  const label = `owner-${now.toISOString().slice(11, 16)}`;
  const created = await kit.createWallet(APP_CONFIG.name, label, {
    autoSubmit: true,
  });

  if (created.submitResult && !created.submitResult.success) {
    const errMsg =
      created.submitResult.error instanceof Error
        ? created.submitResult.error.message
        : typeof created.submitResult.error === "string"
          ? created.submitResult.error
          : "Smart account deployment failed on Stellar Testnet. Please try again.";
    throw new Error(errMsg);
  }

  // Immediately verify session cookie so relay + agent routes are authorized
  const session = await establishVerifiedSession(
    created.contractId,
    created.credentialId,
  );
  return {
    contractId: created.contractId,
    credentialId: created.credentialId,
    sessionVerified: session.ok,
    sessionWarning: session.ok ? undefined : session.error,
  };
}

export async function connectPasskeyWallet(prompt: boolean): Promise<{
  contractId: string;
  credentialId?: string;
} | null> {
  if (!isWebAuthnSupported()) {
    if (prompt) {
      throw new Error("Passkeys are not supported in this browser.");
    }
    return null;
  }
  const kit = getSmartAccountKit();
  const result = await kit.connectWallet(prompt ? { prompt: true } : undefined);
  if (!result || !result.contractId) return null;
  return {
    contractId: result.contractId,
    credentialId: result.credentialId,
  };
}

export async function disconnectWallet(): Promise<void> {
  const kit = getSmartAccountKit();
  await kit.disconnect();
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
}

/**
 * Owner USDC send using the owner's Default rule (contextRuleId = 0).
 * Always selects `contextRuleIds: [0]` explicitly so owner sends never break
 * after adding an agent rule.
 */
export async function sendUsdcAsOwner(
  recipient: string,
  amountWholeUsdc: number,
): Promise<{ ok: true; hash: string } | { ok: false; error: string }> {
  try {
    const kit = getSmartAccountKit();
    const res = await kit.transfer(
      STELLAR_CONFIG.usdcContractId,
      recipient.trim(),
      amountWholeUsdc,
      {
        resolveContextRuleIds: () => [0],
      },
    );
    if (res.success && res.hash) {
      return { ok: true, hash: res.hash };
    }
    const errMsg = !res.success ? res.error.message : "Transfer did not return a hash.";
    const decoded = decodeSmartAccountError(errMsg);
    return { ok: false, error: `${decoded.title}: ${decoded.explanation}` };
  } catch (error) {
    return { ok: false, error: formatPasskeyError(error) };
  }
}

/**
 * Adds or updates the `pocketcap-agent` CallContract(USDC) rule with the
 * `spending_limit` policy.
 *
 * SAFETY:
 * - Agent key goes ONLY on CallContract(USDC), NEVER on Default rule.
 * - Rule name is strictly `pocketcap-agent` (15 bytes <= 20-byte limit).
 */
export async function saveAgentSpendingLimit(input: {
  walletAddress: string;
  limitBaseUnits: bigint;
  existingRuleId: number | null;
  useSevenDayExpiry: boolean;
  currentLedger: number;
}): Promise<{ ok: true; hash: string } | { ok: false; error: string }> {
  try {
    const kit = getSmartAccountKit();

    if (input.existingRuleId !== null) {
      const { result: rule } = await kit.rules.get(input.existingRuleId);
      const client = kit.policyClients.spendingLimit(
        STELLAR_CONFIG.spendingLimitPolicyAddress,
      );
      const tx = await client.setSpendingLimit(input.limitBaseUnits, rule);
      const res = await kit.signAndSubmitAdmin(tx, {
        resolveContextRuleIds: () => [0],
      });
      if (res.success && res.hash) {
        return { ok: true, hash: res.hash };
      }
      return {
        ok: false,
        error: !res.success ? res.error.message : "Could not update daily limit.",
      };
    }

    // Fetch ONLY the derived public key from the server
    const keyRes = await fetch(
      `/api/agent/agent-key?address=${encodeURIComponent(input.walletAddress)}`,
    );
    const keyData = (await keyRes.json()) as {
      agentPublicKey?: string;
      error?: string;
    };
    if (!keyRes.ok || !keyData.agentPublicKey) {
      return {
        ok: false,
        error: keyData.error ?? "Could not load agent public key.",
      };
    }

    const agentSigner = createEd25519Signer(
      STELLAR_CONFIG.ed25519VerifierAddress,
      Keypair.fromPublicKey(keyData.agentPublicKey).rawPublicKey(),
    );
    const contextType = createCallContractContext(STELLAR_CONFIG.usdcContractId);
    // Encode spending_limit policy params as exact Soroban ScVal (alphabetical keys: period_ledgers u32, spending_limit i128)
    const policyParamsScVal = xdr.ScVal.scvMap([
      new xdr.ScMapEntry({
        key: xdr.ScVal.scvSymbol("period_ledgers"),
        val: xdr.ScVal.scvU32(APP_CONFIG.rollingWindowLedgers),
      }),
      new xdr.ScMapEntry({
        key: xdr.ScVal.scvSymbol("spending_limit"),
        val: nativeToScVal(input.limitBaseUnits, { type: "i128" }),
      }),
    ]);
    const policies = new Map<string, xdr.ScVal>([
      [STELLAR_CONFIG.spendingLimitPolicyAddress, policyParamsScVal],
    ]);
    const validUntil =
      input.useSevenDayExpiry && input.currentLedger > 0
        ? input.currentLedger + APP_CONFIG.defaultExpiryLedgers
        : undefined;

    const tx = await kit.rules.add(
      contextType,
      APP_CONFIG.agentRuleName,
      [agentSigner],
      policies,
      validUntil,
    );
    const res = await kit.signAndSubmitAdmin(tx, {
      resolveContextRuleIds: () => [0],
    });
    if (res.success && res.hash) {
      return { ok: true, hash: res.hash };
    }
    return {
      ok: false,
      error: !res.success ? res.error.message : "Could not create agent rule.",
    };
  } catch (error) {
    return { ok: false, error: formatPasskeyError(error) };
  }
}

/**
 * SAFETY RULE: "Remove the limit" ALWAYS revokes the entire agent rule.
 * Never detach the spending-limit policy while leaving the agent key active.
 */
export async function revokeAgentAccess(
  ruleId: number,
): Promise<{ ok: true; hash: string } | { ok: false; error: string }> {
  try {
    const kit = getSmartAccountKit();
    const tx = await kit.rules.remove(ruleId);
    const res = await kit.signAndSubmitAdmin(tx, {
      resolveContextRuleIds: () => [0],
    });
    if (res.success && res.hash) {
      return { ok: true, hash: res.hash };
    }
    return {
      ok: false,
      error: !res.success ? res.error.message : "Could not revoke agent key.",
    };
  } catch (error) {
    return { ok: false, error: formatPasskeyError(error) };
  }
}
