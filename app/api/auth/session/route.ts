import { NextResponse } from "next/server";
import { readSessionFromRequest } from "@/lib/wallet/session";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const session = readSessionFromRequest(request);
    if (!session) {
      return NextResponse.json({ authenticated: false, walletAddress: null });
    }
    return NextResponse.json({
      authenticated: true,
      walletAddress: session.walletAddress,
    });
  } catch (error) {
    console.error("[api/auth/session] Session read failed:", error);
    return NextResponse.json({ authenticated: false, walletAddress: null });
  }
}
