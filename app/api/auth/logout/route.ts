import { NextResponse } from "next/server";
import {
  buildClearSessionCookieHeader,
  isHttpsRequest,
} from "@/lib/wallet/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const res = NextResponse.json({ authenticated: false });
  res.headers.set(
    "Set-Cookie",
    buildClearSessionCookieHeader(isHttpsRequest(request)),
  );
  return res;
}
