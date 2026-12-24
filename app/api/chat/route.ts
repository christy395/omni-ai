import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { decryptProviderKey } from "@/lib/crypto";
import { MODELS, type ProviderId } from "@/lib/models";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  images?: string[];
};

const SYSTEM_PROMPT =
  "You are a helpful, accurate AI assistant inside Omni AI. Be clear and useful. When uncertain, say so. Do not claim to have performed actions you have not performed.";

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function withinRateLimit(userId: string) {
  const now = Date.now();
  const current = rateBuckets.get(userId);
  if (!current || current.resetAt <= now) {
    rateBuckets.set(userId, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (current.count >= 12) return false;
  current.count += 1;
  return true;
}

function defaultBaseFor(provider: ProviderId): string | undefined {
  switch (provider) {
    case "openai": return "https://api.openai.com/v1";
    case "xai": return "https://api.x.ai/v1";
    case "glm": return "https://api.z.ai/api/paas/v4";
    case "gemini":
    case "anthropic": return undefined;
    case "christy": return undefined;
    default: return undefined;
  }
}

function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

function messageText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function imageParts(images: string[]) {
  return images.map((url) => ({
    type: "image_url",
    image_url: { url }
  }));
}

function validateImages(images: unknown): string[] {
  if (!Array.isArray(images)) return [];
  return images.filter((item): item is string =>
    typeof item === "string" &&
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(item) &&
    item.length <= 2_800_000
  ).slice(0, 1);
}

async function readProviderError(response: Response) {
  const raw = await response.text();
  try {
    const parsed = JSON.parse(raw);
    return parsed?.error?.message || parsed?.message || raw.slice(0, 600);
  } catch {
    return raw.slice(0, 600) || response.statusText;
  }
}

async function callOpenAIResponses(
  base: string,
  key: string,
  model: string,
  messages: ChatMessage[]
) {
  const input = messages.map((message) => message.role === "assistant"
    ? { role: "assistant", content: message.content }
    : {
        role: "user",
        content: [
          { type: "input_text", text: message.content },
          ...(message.images || []).map((url) => ({ type: "input_image", image_url: url }))
        ]
      });

  const response = await fetch(`${base}/responses`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`
    },
    body: JSON.stringify({
      model,
      instructions: SYSTEM_PROMPT,
      input,
      max_output_tokens: 2048
    }),
    signal: AbortSignal.timeout(65_000)
  });

  if (!response.ok) throw new Error(await readProviderError(response));
  const data = await response.json();
  const answer = typeof data?.output_text === "string"
    ? data.output_text
    : (data?.output || []).flatMap((item: { content?: { type?: string; text?: string }[] }) => item.content || [])
        .filter((part: { type?: string }) => part.type === "output_text" || part.type === "text")
        .map((part: { text?: string }) => part.text || "")
        .join("\n")
        .trim();
  if (!answer) throw new Error("OpenAI returned an empty response.");
  return answer;
}

async function callOpenAICompatible(
  base: string,
  key: string,
  model: string,
  messages: ChatMessage[]
) {
  const formatted = [
    { role: "system", content: SYSTEM_PROMPT },
    ...messages.map((m) => ({
      role: m.role,
      content: m.images?.length
        ? [{ type: "text", text: m.content }, ...imageParts(m.images)]
        : m.content
    }))
  ];

  const response = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`
    },
    body: JSON.stringify({ model, messages: formatted, temperature: 0.7, max_tokens: 2048 }),
    signal: AbortSignal.timeout(65_000)
  });

  if (!response.ok) throw new Error(await readProviderError(response));
  const data = await response.json();
  const answer = data?.choices?.[0]?.message?.content;
  if (typeof answer === "string") return answer;
  if (Array.isArray(answer)) return answer.map((part: { text?: string }) => part.text || "").join("\n");
  throw new Error("The provider returned an empty response.");
}

async function callGemini(model: string, key: string, messages: ChatMessage[]) {
  const contents = messages.map((message) => ({
    role: message.role === "assistant" ? "model" : "user",
    parts: [
      { text: message.content },
      ...(message.images || []).map((url) => {
        const match = url.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
        return match
          ? { inlineData: { mimeType: match[1], data: match[2] } }
          : { text: "[Image omitted: unsupported image format]" };
      })
    ]
  }));

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents,
        generationConfig: { temperature: 0.7, maxOutputTokens: 2048 }
      }),
      signal: AbortSignal.timeout(65_000)
    }
  );

  if (!response.ok) throw new Error(await readProviderError(response));
  const data = await response.json();
  const parts = data?.candidates?.[0]?.content?.parts || [];
  const answer = parts.map((part: { text?: string }) => part.text || "").join("\n").trim();
  if (!answer) throw new Error("Gemini returned an empty response.");
  return answer;
}

async function callAnthropic(model: string, key: string, messages: ChatMessage[]) {
  const formatted = messages.map((message) => ({
    role: message.role,
    content: [
      { type: "text", text: message.content },
      ...(message.images || []).flatMap((url) => {
        const match = url.match(/^data:(image\/(?:png|jpeg|gif|webp));base64,(.+)$/);
        return match
          ? [{ type: "image", source: { type: "base64", media_type: match[1], data: match[2] } }]
          : [];
      })
    ]
  }));

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": key,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify({
      model,
      system: SYSTEM_PROMPT,
      max_tokens: 2048,
      messages: formatted
    }),
    signal: AbortSignal.timeout(65_000)
  });

  if (!response.ok) throw new Error(await readProviderError(response));
  const data = await response.json();
  const answer = (data?.content || [])
    .filter((part: { type?: string }) => part.type === "text")
    .map((part: { text?: string }) => part.text || "")
    .join("\n")
    .trim();
  if (!answer) throw new Error("Anthropic returned an empty response.");
  return answer;
}

export async function POST(request: NextRequest) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const accessToken = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!supabaseUrl || !supabaseAnonKey || !accessToken) {
      return fail("Please sign in to use Omni AI.", 401);
    }
    const authClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data: authData, error: authError } = await authClient.auth.getUser(accessToken);
    if (authError || !authData.user) return fail("Your session has expired. Please sign in again.", 401);

    const expectedCode = process.env.OMNI_ACCESS_CODE;
    if (expectedCode && request.headers.get("x-omni-access-code") !== expectedCode) {
      return fail("This workspace is protected. Add the workspace access code in Settings.", 401);
    }
    if (!withinRateLimit(authData.user.id)) {
      return fail("Too many requests from this connection. Please wait a minute and try again.", 429);
    }
    const body = await request.json();
    const provider = body?.provider as ProviderId;
    const model = typeof body?.model === "string" ? body.model : "";
    const selected = MODELS.find((item) => item.id === model && item.provider === provider);

    if (!selected) return fail("Please choose a supported model.", 400);

    const messages: ChatMessage[] = Array.isArray(body?.messages)
      ? body.messages.slice(-12).map((item: any) => ({
          role: item?.role === "assistant" ? "assistant" : "user",
          content: messageText(item?.content).slice(0, 40_000),
          images: validateImages(item?.images)
        }))
      : [];

    if (!messages.length || !messages.some((item) => item.role === "user" && item.content.trim())) {
      return fail("Write a message before sending.", 400);
    }

    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!serviceKey) return fail("Omni AI server storage is not configured. Add SUPABASE_SERVICE_ROLE_KEY in Vercel.", 503);

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data: credential, error: credentialError } = await admin
      .from("provider_credentials")
      .select("encrypted_api_key,base_url,model_override")
      .eq("user_id", authData.user.id)
      .eq("provider", provider)
      .maybeSingle();

    if (credentialError) return fail("Could not load your saved API key. Check the provider_credentials table setup.", 503);
    if (!credential?.encrypted_api_key) {
      return fail(`Add your own ${provider} API key in Settings before using this model.`, 403);
    }

    let apiKey: string;
    try {
      apiKey = decryptProviderKey(credential.encrypted_api_key);
    } catch {
      return fail("Your saved API key could not be decrypted. The server encryption key may have changed.", 503);
    }

    const config = {
      key: apiKey,
      base: credential.base_url || defaultBaseFor(provider),
      model: credential.model_override || undefined
    };
    const resolvedModel = provider === "christy" ? (config.model || model) : model;
    let answer: string;

    if (provider === "openai" || provider === "xai") {
      answer = await callOpenAIResponses(config.base || "https://api.openai.com/v1", config.key, resolvedModel, messages);
    } else if (provider === "gemini") {
      answer = await callGemini(resolvedModel, config.key, messages);
    } else if (provider === "anthropic") {
      answer = await callAnthropic(resolvedModel, config.key, messages);
    } else {
      if (!config.base) return fail("Set CHRISTY_AI_BASE_URL to your model's OpenAI-compatible API base URL.", 503);
      answer = await callOpenAICompatible(config.base, config.key, resolvedModel, messages);
    }

    return NextResponse.json({ answer, model: resolvedModel, provider });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected server error.";
    const safeMessage = message.includes("fetch failed") ? "Could not reach the AI provider. Check its endpoint and try again." : message;
    return NextResponse.json({ error: safeMessage }, { status: 502 });
  }
}
