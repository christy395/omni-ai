import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getMongoDb } from "@/lib/mongodb";
import { createSession, hashPassword, isValidEmail } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    if (!isValidEmail(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    if (password.length < 8 || password.length > 128) {
      return NextResponse.json({ error: "Use a password between 8 and 128 characters." }, { status: 400 });
    }
    const db = await getMongoDb();
    const userId = new ObjectId();
    const now = new Date();
    try {
      await db.collection("users").insertOne({
        _id: userId,
        email,
        passwordHash: await hashPassword(password),
        createdAt: now,
        updatedAt: now
      });
    } catch (error: any) {
      if (error?.code === 11000) return NextResponse.json({ error: "An account with this email already exists. Sign in instead." }, { status: 409 });
      throw error;
    }
    const response = NextResponse.json({ user: { id: userId.toString(), email } }, { status: 201 });
    await createSession(userId, response);
    return response;
  } catch (error) {
    console.error("Omni AI registration error:", error);
    return NextResponse.json({ error: "Account creation is unavailable. Check the MongoDB connection and try again." }, { status: 503 });
  }
}
