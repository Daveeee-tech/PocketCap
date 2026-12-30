import { NextResponse } from "next/server";
import {
  Address,
  BASE_FEE,
  Contract,
  Keypair,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  rpc,
} from "@stellar/stellar-sdk";
import { STELLAR_CONFIG } from "@/lib/config";
import { getTreasurySecretKey } from "@/lib/stellar/env";
import { createRpcServer, getUsdcBalanceBaseUnits } from "@/lib/stellar/rpc";
import { formatUsdDisplay } from "@/lib/stellar/amounts";
import { isStellarContractAddress } from "@/lib/stellar/format";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { readSessionFromRequest } from "@/lib/wallet/session";
import { saveTransactionRecord } from "@/lib/db/transactions";

export const runtime = "nodejs";
export const maxDuration = 60;

const FAUCET_AMOUNT_BASE_UNITS = 100_000_000n; // $10.00 Testnet USDC

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`faucet:${ip}`, 5, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: `Please wait ${rl.retryAfterSeconds}s before requesting more test USDC.`,
      },
      { status: 429 },
    );
  }

  const session = readSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { error: "Verify your passkey session first to claim test USDC." },
      { status: 401 },
    );
  }

  let body: { address?: string };
  try {
    body = (await request.json()) as { address?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const address = body.address?.trim() ?? "";
  if (!isStellarContractAddress(address)) {
    return NextResponse.json(
      { error: "Provide a valid smart-account address (C...)." },
      { status: 400 },
    );
  }

  if (session.walletAddress !== address) {
    return NextResponse.json(
      { error: "You can only claim test USDC for your signed-in wallet." },
      { status: 403 },
    );
  }

  try {
    const server = createRpcServer();
    const treasuryKp = Keypair.fromSecret(getTreasurySecretKey());
    const treasuryBal = await getUsdcBalanceBaseUnits(
      treasuryKp.publicKey(),
      server,
    );

    if (treasuryBal < FAUCET_AMOUNT_BASE_UNITS) {
      return NextResponse.json(
        {
          error:
            "The demo treasury is low on Testnet USDC. Fund the treasury address at https://faucet.circle.com/ (Stellar Testnet).",
          treasuryAddress: treasuryKp.publicKey(),
          treasuryBalanceDisplay: formatUsdDisplay(treasuryBal),
        },
        { status: 503 },
      );
    }

    const treasuryAccount = await server.getAccount(treasuryKp.publicKey());
    const token = new Contract(STELLAR_CONFIG.usdcContractId);
    const tx = new TransactionBuilder(treasuryAccount, {
      fee: BASE_FEE,
      networkPassphrase: STELLAR_CONFIG.networkPassphrase,
    })
      .addOperation(
        token.call(
          "transfer",
          new Address(treasuryKp.publicKey()).toScVal(),
          new Address(address).toScVal(),
          nativeToScVal(FAUCET_AMOUNT_BASE_UNITS, { type: "i128" }),
        ),
      )
      .setTimeout(30)
      .build();

    const sim = await server.simulateTransaction(tx);
    if (!rpc.Api.isSimulationSuccess(sim)) {
      return NextResponse.json(
        {
          error: rpc.Api.isSimulationError(sim)
            ? sim.error
            : "Test USDC transfer simulation failed.",
        },
        { status: 400 },
      );
    }

    const assembled = rpc.assembleTransaction(tx, sim).build();
    assembled.sign(treasuryKp);
    const sendRes = await server.sendTransaction(assembled);
    if (sendRes.status !== "PENDING") {
      return NextResponse.json(
        { error: `Network returned status ${sendRes.status}.` },
        { status: 400 },
      );
    }

    for (let i = 0; i < 20; i++) {
      const check = await server.getTransaction(sendRes.hash);
      if (check.status === "SUCCESS") {
        const amountDisplay = formatUsdDisplay(FAUCET_AMOUNT_BASE_UNITS);
        await saveTransactionRecord({
          id: sendRes.hash,
          walletAddress: address,
          kind: "received",
          itemName: "Testnet USDC faucet",
          amountBaseUnits: FAUCET_AMOUNT_BASE_UNITS.toString(),
          amountDisplay,
          status: "approved",
          createdAt: new Date().toISOString(),
          txHash: sendRes.hash,
          counterparty: treasuryKp.publicKey(),
        }).catch(() => {});
        return NextResponse.json({
          success: true,
          hash: sendRes.hash,
          amountBaseUnits: FAUCET_AMOUNT_BASE_UNITS.toString(),
          amountDisplay,
        });
      }
      if (check.status === "FAILED") {
        return NextResponse.json(
          { error: `Transfer ${sendRes.hash} failed on-chain.`, hash: sendRes.hash },
          { status: 400 },
        );
      }
      await new Promise((r) => setTimeout(r, 1000));
    }

    return NextResponse.json({
      success: true,
      hash: sendRes.hash,
      pending: true,
      amountBaseUnits: FAUCET_AMOUNT_BASE_UNITS.toString(),
      amountDisplay: formatUsdDisplay(FAUCET_AMOUNT_BASE_UNITS),
    });
  } catch (error) {
    console.error("[api/wallet/faucet] Funding error:", error);
    return NextResponse.json(
      {
        error:
          "Could not send test USDC right now. Please try again in a moment.",
      },
      { status: 500 },
    );
  }
}
