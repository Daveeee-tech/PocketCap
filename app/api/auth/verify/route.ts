import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  buildSessionCookieHeader,
  createSessionToken,
  isHttpsRequest,
  verifyChallengeToken,
} from "@/lib/wallet/session";
import { getDefaultRulePasskeySigners } from "@/lib/wallet/allowance";
import { createRpcServer } from "@/lib/stellar/rpc";

export const runtime = "nodejs";

/**
 * Converts a raw 65-byte uncompressed P-256 (secp256r1) public key (0x04 || X || Y)
 * into a Node.js KeyObject for WebAuthn assertion verification.
 */
function p256PublicKeyFromRaw(raw65: Buffer): crypto.KeyObject {
  const x = raw65.subarray(1, 33).toString("base64url");
  const y = raw65.subarray(33, 65).toString("base64url");
  return crypto.createPublicKey({
    key: {
      kty: "EC",
      crv: "P-256",
      x,
      y,
    },
    format: "jwk",
  });
}

export async function POST(request: Request) {
  let body: {
    challengeToken?: string;
    credentialId?: string;
    authenticatorData?: string;
    clientDataJSON?: string;
    signature?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  let challenge;
  try {
    challenge = verifyChallengeToken(body.challengeToken);
  } catch (error) {
    console.error("[api/auth/verify] Challenge token verification failed:", error);
    return NextResponse.json(
      {
        error:
          "Passkey sign-in isn't configured on this server right now. Please try again in a moment.",
      },
      { status: 503 },
    );
  }
  if (!challenge) {
    return NextResponse.json(
      { error: "Login challenge expired or invalid. Try signing in again." },
      { status: 401 },
    );
  }

  if (
    !body.authenticatorData ||
    !body.clientDataJSON ||
    !body.signature ||
    !body.credentialId
  ) {
    return NextResponse.json(
      { error: "Missing passkey assertion fields." },
      { status: 400 },
    );
  }

  try {
    const clientDataBuf = Buffer.from(body.clientDataJSON, "base64url");
    const clientData = JSON.parse(clientDataBuf.toString("utf8")) as {
      type?: string;
      challenge?: string;
      origin?: string;
    };

    if (clientData.type !== "webauthn.get") {
      return NextResponse.json(
        { error: "Unexpected WebAuthn assertion type." },
        { status: 401 },
      );
    }

    if (clientData.challenge !== challenge.nonce) {
      return NextResponse.json(
        { error: "Passkey challenge mismatch." },
        { status: 401 },
      );
    }

    // Validate WebAuthn origin matches this site (prevents cross-origin assertion replay)
    const allowedOrigins = new Set<string>();
    const reqOrigin = request.headers.get("origin")?.trim();
    if (reqOrigin) allowedOrigins.add(reqOrigin);
    try {
      allowedOrigins.add(new URL(request.url).origin);
    } catch {
      // ignore malformed URL
    }
    const configuredUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
    if (configuredUrl) {
      try {
        allowedOrigins.add(new URL(configuredUrl).origin);
      } catch {
        // ignore malformed env
      }
    }
    if (
      !clientData.origin ||
      (allowedOrigins.size > 0 && !allowedOrigins.has(clientData.origin))
    ) {
      return NextResponse.json(
        { error: "Passkey origin mismatch. Sign in directly on PocketCap." },
        { status: 401 },
      );
    }

    // Verify passkey against the public key actually registered on the wallet's Default rule on-chain
    const server = createRpcServer();
    let passkeys = await getDefaultRulePasskeySigners(
      challenge.walletAddress,
      server,
    );
    // Brief retry in case the wallet was just deployed in the previous ledger
    if (passkeys.length === 0) {
      await new Promise((r) => setTimeout(r, 1500));
      passkeys = await getDefaultRulePasskeySigners(
        challenge.walletAddress,
        server,
      );
    }

    if (passkeys.length === 0) {
      return NextResponse.json(
        {
          error:
            "This wallet address is not deployed on Stellar Testnet yet (it may be an older passkey from before the relay fix). Click Sign out, then Sign in with your newest passkey or Create wallet with passkey.",
        },
        { status: 403 },
      );
    }

    const authDataBuf = Buffer.from(body.authenticatorData, "base64url");
    const signatureBuf = Buffer.from(body.signature, "base64url");
    const clientDataHash = crypto.createHash("sha256").update(clientDataBuf).digest();
    const signedPayload = Buffer.concat([authDataBuf, clientDataHash]);

    const credIdBuf = Buffer.from(body.credentialId, "base64url");
    const exactMatch = passkeys.find(
      (pk) =>
        pk.credentialId.equals(credIdBuf) ||
        pk.credentialIdBase64Url === body.credentialId,
    );

    const candidates = exactMatch ? [exactMatch] : passkeys;
    const verified = candidates.some((pk) => {
      try {
        const keyObj = p256PublicKeyFromRaw(pk.publicKey);
        return crypto.verify("sha256", signedPayload, keyObj, signatureBuf);
      } catch {
        return false;
      }
    });

    if (!verified) {
      return NextResponse.json(
        {
          error:
            "That passkey does not match the owner passkey on this wallet. Choose the passkey you created this wallet with.",
        },
        { status: 403 },
      );
    }

    const token = createSessionToken({
      walletAddress: challenge.walletAddress,
      keyId: body.credentialId,
    });
    const res = NextResponse.json({
      authenticated: true,
      walletAddress: challenge.walletAddress,
    });
    res.headers.set(
      "Set-Cookie",
      buildSessionCookieHeader(token, isHttpsRequest(request)),
    );
    return res;
  } catch (error) {
    console.error("[api/auth/verify] Assertion verification failed:", error);
    return NextResponse.json(
      {
        error:
          "Could not verify your passkey right now. Please try signing in again.",
      },
      { status: 500 },
    );
  }
}
