import { NextResponse } from "next/server";
import { readSessionFromRequest } from "@/lib/wallet/session";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const session = readSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ authenticated: false, walletAddress: null });
  }
  return NextResponse.json({
    authenticated: true,
    walletAddress: session.walletAddress,
  });
}
