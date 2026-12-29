import { NextResponse } from "next/server";
import { Address, scValToNative, xdr } from "@stellar/stellar-sdk";
import { STELLAR_CONFIG } from "@/lib/config";
import { getMerchantPublicKey } from "@/lib/stellar/env";
import { createRpcServer } from "@/lib/stellar/rpc";
import { isStellarContractAddress } from "@/lib/stellar/format";
import type { ActivityItem } from "@/lib/wallet/types";

export const runtime = "nodejs";

/**
 * Reads recent on-chain USDC transfer events involving the smart account
 * using Soroban RPC `getEvents`. (Horizon does not index C... account history.)
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const address = searchParams.get("address")?.trim() ?? "";

  if (!isStellarContractAddress(address)) {
    return NextResponse.json(
      { error: "Provide a valid smart-account address (C...)." },
      { status: 400 },
    );
  }

  try {
    const server = createRpcServer();
    const latest = await server.getLatestLedger();
    // RPC retains recent events (~17k ledgers on public Testnet); clamp safely
    const startLedger = Math.max(1, latest.sequence - 10_000);
    const addrTopic = new Address(address).toScVal().toXDR("base64");
    const transferTopic = xdr.ScVal.scvSymbol("transfer").toXDR("base64");

    const [outgoingRes, incomingRes] = await Promise.all([
      server
        .getEvents({
          startLedger,
          filters: [
            {
              type: "contract",
              contractIds: [STELLAR_CONFIG.usdcContractId],
              topics: [[transferTopic, addrTopic, "*"]],
            },
          ],
          limit: 50,
        })
        .catch(() => ({ events: [] })),
      server
        .getEvents({
          startLedger,
          filters: [
            {
              type: "contract",
              contractIds: [STELLAR_CONFIG.usdcContractId],
              topics: [[transferTopic, "*", addrTopic]],
            },
          ],
          limit: 50,
        })
        .catch(() => ({ events: [] })),
    ]);

    const items: ActivityItem[] = [];
    const seen = new Set<string>();
    let merchantAddress = "";
    try {
      merchantAddress = getMerchantPublicKey();
    } catch {
      merchantAddress = "";
    }

    const pushEvent = (
      ev: {
        id: string;
        ledgerClosedAt: string;
        txHash?: string;
        topic: xdr.ScVal[];
        value: xdr.ScVal;
      },
      direction: "out" | "in",
    ) => {
      if (seen.has(ev.id)) return;
      seen.add(ev.id);

      const fromAddr = ev.topic[1] ? String(scValToNative(ev.topic[1])) : "";
      const toAddr = ev.topic[2] ? String(scValToNative(ev.topic[2])) : "";
      const rawAmount = scValToNative(ev.value);
      const amount =
        typeof rawAmount === "bigint"
          ? rawAmount.toString()
          : String(rawAmount ?? "0");
      const isAgentPayment =
        direction === "out" &&
        Boolean(merchantAddress) &&
        toAddr === merchantAddress;

      items.push({
        id: ev.id,
        timestamp: ev.ledgerClosedAt,
        actor:
          direction === "in"
            ? "received"
            : isAgentPayment
              ? "agent"
              : "you",
        status: "paid",
        title:
          direction === "in"
            ? "Received USDC"
            : isAgentPayment
              ? "Agent x402 payment"
              : "USDC transfer",
        counterparty: direction === "in" ? fromAddr : toAddr,
        amountBaseUnits: amount,
        txHash: ev.txHash,
      });
    };

    for (const ev of outgoingRes.events) pushEvent(ev, "out");
    for (const ev of incomingRes.events) pushEvent(ev, "in");

    items.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));

    return NextResponse.json({
      items,
      startLedger,
      latestLedger: latest.sequence,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not load on-chain transfer events.",
      },
      { status: 500 },
    );
  }
}
