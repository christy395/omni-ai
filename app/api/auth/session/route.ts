import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser(request);
    return NextResponse.json({ user });
  } catch (error) {
    console.error("Omni AI session check failed:", error);
    return NextResponse.json({ error: "Session storage is unavailable." }, { status: 503 });
  }
}
