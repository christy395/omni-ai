import { NextRequest, NextResponse } from "next/server";
import { getMongoDb } from "@/lib/mongodb";
import { createSession, isValidEmail, verifyPassword } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    if (!isValidEmail(email) || !password || password.length > 128) {
      return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
    }
    const db = await getMongoDb();
    const user = await db.collection("users").findOne({ email });
    const valid = user && typeof user.passwordHash === "string"
      ? await verifyPassword(password, user.passwordHash)
      : false;
    if (!valid || !user) return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
    const response = NextResponse.json({ user: { id: user._id.toString(), email: user.email } });
    await createSession(user._id, response);
    return response;
  } catch (error) {
    console.error("Omni AI login error:", error);
    return NextResponse.json({ error: "Sign-in is unavailable. Check the MongoDB connection and try again." }, { status: 503 });
  }
}
