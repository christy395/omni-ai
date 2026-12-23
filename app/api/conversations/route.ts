import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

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

function getSupabase(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!url || !anonKey || !token) return null;
  const supabase = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  return { supabase, token };
}

async function authenticatedUser(request: NextRequest) {
  const context = getSupabase(request);
  if (!context) return null;
  const { data, error } = await context.supabase.auth.getUser(context.token);
  if (error || !data.user) return null;
  return { ...context, user: data.user };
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
  const auth = await authenticatedUser(request);
  if (!auth) return fail("Please sign in to access your saved chats.", 401);

  const { data, error } = await auth.supabase
    .from("conversations")
    .select("id,title,model_id,messages,updated_at")
    .eq("user_id", auth.user.id)
    .order("updated_at", { ascending: false })
    .limit(200);

  if (error) return fail("Could not load saved chats. Check that the Supabase conversations table has been created.", 503);

  const conversations = (data || []).map((row: any) => ({
    id: row.id,
    title: row.title,
    modelId: row.model_id,
    messages: safeMessages(row.messages),
    updatedAt: Date.parse(row.updated_at) || Date.now()
  }));
  return NextResponse.json({ conversations });
}

export async function POST(request: NextRequest) {
  const auth = await authenticatedUser(request);
  if (!auth) return fail("Please sign in to save your chats.", 401);

  const body = await request.json().catch(() => null);
  if (!body || !Array.isArray(body.conversations) || body.conversations.length > 200) {
    return fail("Invalid conversation data.");
  }

  const rows = body.conversations.flatMap((item: any) => {
    if (!item || typeof item.id !== "string" || typeof item.modelId !== "string") return [];
    const messages = safeMessages(item.messages);
    return [{
      id: item.id.slice(0, 100),
      user_id: auth.user.id,
      title: typeof item.title === "string" ? item.title.slice(0, 160) : "New conversation",
      model_id: item.modelId.slice(0, 120),
      messages,
      updated_at: new Date(
        typeof item.updatedAt === "number" && Number.isFinite(item.updatedAt)
          ? item.updatedAt
          : Date.now()
      ).toISOString()
    }];
  });

  if (rows.length) {
    const { error } = await auth.supabase.from("conversations").upsert(rows, { onConflict: "id" });
    if (error) return fail("Could not save your chats. Check the Supabase table and row-level security policies.", 503);
  }

  const deletedIds = Array.isArray(body.deletedIds)
    ? body.deletedIds.filter((id: unknown): id is string => typeof id === "string").slice(0, 200)
    : [];
  if (deletedIds.length) {
    const { error } = await auth.supabase
      .from("conversations")
      .delete()
      .eq("user_id", auth.user.id)
      .in("id", deletedIds);
    if (error) return fail("Chats were saved, but one or more deletions could not be synced.", 503);
  }

  return NextResponse.json({ saved: rows.length, deleted: deletedIds.length });
}
