import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  buildSessionCookieHeader,
  createSessionToken,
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

  const challenge = verifyChallengeToken(body.challengeToken);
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

    // Verify passkey against the public key actually registered on the wallet's Default rule on-chain
    const server = createRpcServer();
    const passkeys = await getDefaultRulePasskeySigners(
      challenge.walletAddress,
      server,
    );

    const credIdBuf = Buffer.from(body.credentialId, "base64url");
    const matched = passkeys.find((pk) => pk.credentialId.equals(credIdBuf));

    if (!matched) {
      return NextResponse.json(
        {
          error:
            "This passkey is not an authorized owner signer on the wallet's Default rule.",
        },
        { status: 403 },
      );
    }

    const authDataBuf = Buffer.from(body.authenticatorData, "base64url");
    const signatureBuf = Buffer.from(body.signature, "base64url");
    const clientDataHash = crypto.createHash("sha256").update(clientDataBuf).digest();
    const signedPayload = Buffer.concat([authDataBuf, clientDataHash]);

    const keyObj = p256PublicKeyFromRaw(matched.publicKey);
    const verified = crypto.verify("sha256", signedPayload, keyObj, signatureBuf);

    if (!verified) {
      return NextResponse.json(
        { error: "Passkey signature verification failed." },
        { status: 401 },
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
    res.headers.set("Set-Cookie", buildSessionCookieHeader(token));
    return res;
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not verify passkey assertion.",
      },
      { status: 500 },
    );
  }
}
