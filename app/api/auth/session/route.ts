import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getMongoDb } from "@/lib/mongodb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!process.env.MONGODB_URI) {
    return NextResponse.json({ error: "MONGODB_URI is missing from the Vercel production environment.", code: "MONGODB_URI_MISSING" }, { status: 503 });
  }
  try {
    const db = await getMongoDb();
    await db.command({ ping: 1 });
    const user = await getCurrentUser(request);
    return NextResponse.json({ user });
  } catch (error) {
    console.error("Omni AI session check failed:", error);
    const errorText = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    const authFailure = /bad auth|authentication failed/i.test(errorText);
    return NextResponse.json({
      error: authFailure
        ? "MongoDB Atlas rejected the database username or password in MONGODB_URI."
        : "MONGODB_URI is present, but MongoDB could not complete the connection. Check the Atlas cluster and Network Access settings.",
      code: authFailure ? "MONGODB_AUTH_FAILED" : "MONGODB_CONNECTION_FAILED"
    }, { status: 503 });
  }
}
