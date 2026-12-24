import { ObjectId } from "mongodb";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getMongoDb } from "@/lib/mongodb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SafeMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  modelId?: string;
  alternates?: { modelId: string; answer: string; error?: string }[];
  error?: boolean;
};

function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

function safeMessages(value: unknown): SafeMessage[] {
  if (!Array.isArray(value)) return [];
  return value.slice(-500).flatMap((item: any) => {
    if (!item || (item.role !== "user" && item.role !== "assistant")) return [];
    const content = typeof item.content === "string" ? item.content.slice(0, 40000) : "";
    const hasImage = Array.isArray(item.images) && item.images.length > 0;
    return [{
      id: typeof item.id === "string" ? item.id.slice(0, 100) : crypto.randomUUID(),
      role: item.role,
      content: hasImage && !content.includes("[Image attached]")
        ? content + "\n\n[Image attached in the original session]"
        : content,
      ...(typeof item.modelId === "string" ? { modelId: item.modelId.slice(0, 120) } : {}),
      ...(typeof item.error === "boolean" ? { error: item.error } : {}),
      ...(Array.isArray(item.alternates) ? {
        alternates: item.alternates.slice(0, 4).flatMap((alt: any) =>
          alt && typeof alt.modelId === "string" && typeof alt.answer === "string"
            ? [{
                modelId: alt.modelId.slice(0, 120),
                answer: alt.answer.slice(0, 40000),
                ...(typeof alt.error === "string" ? { error: alt.error.slice(0, 2000) } : {})
              }]
            : []
        )
      } : {})
    }];
  });
}

export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return fail("Please sign in to access your saved chats.", 401);
    const db = await getMongoDb();
    const rows = await db.collection("conversations")
      .find({ userId: new ObjectId(user.id) })
      .sort({ updatedAt: -1 })
      .limit(200)
      .toArray();
    const conversations = rows.map((row: any) => {
      const parsedDate = typeof row.updatedAt === "string" ? Date.parse(row.updatedAt) : NaN;
      const updatedAt = row.updatedAt instanceof Date
        ? row.updatedAt.getTime()
        : (typeof row.updatedAt === "number" && Number.isFinite(row.updatedAt)
          ? row.updatedAt
          : (Number.isFinite(parsedDate) ? parsedDate : Date.now()));
      return {
        id: typeof row.id === "string" && row.id ? row.id.slice(0, 100) : new ObjectId().toString(),
        title: typeof row.title === "string" ? row.title.slice(0, 160) : "New conversation",
        modelId: typeof row.modelId === "string" ? row.modelId.slice(0, 120) : "gpt-4.1",
        messages: safeMessages(row.messages),
        updatedAt
      };
    });
    return NextResponse.json({ conversations });
  } catch (error) {
    console.error("Omni AI conversation load error:", error);
    return fail("Could not load saved chats. Check the MongoDB connection.", 503);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return fail("Please sign in to save your chats.", 401);
    const body = await request.json().catch(() => null);
    if (!body || !Array.isArray(body.conversations) || body.conversations.length > 200) return fail("Invalid conversation data.");

    const db = await getMongoDb();
    const userId = new ObjectId(user.id);
    const now = new Date();
    const operations = body.conversations.flatMap((item: any) => {
      if (!item || typeof item.id !== "string" || typeof item.modelId !== "string") return [];
      const messages = safeMessages(item.messages);
      const updatedAt = new Date(
        typeof item.updatedAt === "number" && Number.isFinite(item.updatedAt) && item.updatedAt > 0
          ? item.updatedAt
          : Date.now()
      );
      const document = {
        id: item.id.slice(0, 100),
        userId,
        title: typeof item.title === "string" ? item.title.slice(0, 160) : "New conversation",
        modelId: item.modelId.slice(0, 120),
        messages,
        updatedAt,
        createdAt: now
      };
      return [{
        updateOne: {
          filter: { userId, id: document.id },
          update: { $set: { title: document.title, modelId: document.modelId, messages, updatedAt }, $setOnInsert: { createdAt: now } },
          upsert: true
        }
      }];
    });

    if (operations.length) await db.collection("conversations").bulkWrite(operations, { ordered: false });
    const deletedIds = Array.isArray(body.deletedIds)
      ? body.deletedIds.filter((id: unknown): id is string => typeof id === "string").slice(0, 200)
      : [];
    if (deletedIds.length) {
      await db.collection("conversations").deleteMany({
        userId,
        id: { $in: deletedIds.map((id: string) => id.slice(0, 100)) }
      });
    }
    return NextResponse.json({ saved: operations.length, deleted: deletedIds.length });
  } catch (error) {
    console.error("Omni AI conversation save error:", error);
    return fail("Could not save your chats to MongoDB.", 503);
  }
}
