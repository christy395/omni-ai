import { NextRequest, NextResponse } from "next/server";
import { getMongoDb } from "@/lib/mongodb";
import { clearSessionCookie, SESSION_COOKIE } from "@/lib/auth";
import { createHash } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const token = request.cookies.get(SESSION_COOKIE)?.value;
    if (token) {
      const tokenHash = createHash("sha256").update(token).digest("hex");
      const db = await getMongoDb();
      await db.collection("sessions").deleteOne({ tokenHash });
    }
    const response = NextResponse.json({ signedOut: true });
    clearSessionCookie(response);
    return response;
  } catch (error) {
    console.error("Omni AI logout error:", error);
    const response = NextResponse.json({ error: "Could not sign out. Try again." }, { status: 503 });
    clearSessionCookie(response);
    return response;
  }
}
