import { createClient } from "@supabase/supabase-js";
import { isIP } from "node:net";
import { NextRequest, NextResponse } from "next/server";
import { encryptProviderKey } from "@/lib/crypto";
import { MODELS, PROVIDER_NAMES, type ProviderId } from "@/lib/models";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const allowedProviders = new Set(Object.keys(PROVIDER_NAMES));

function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

async function getContext(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!url || !publicKey || !token) return null;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) return null;

  const authClient = createClient(url, publicKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await authClient.auth.getUser(token);
  if (error || !data.user) return null;

  // Service-role access is server-only; all queries are explicitly scoped to the authenticated user ID.
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  return { admin, user: data.user };
}

function isSafeHttpsUrl(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) return false;
    if (isIP(host)) return false;
    if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return false;
    if (/^(127\.|10\.|192\.168\.|169\.254\.)/.test(host) || host === "::1" || host.startsWith("fc") || host.startsWith("fd")) return false;
    return true;
  } catch {
    return false;
  }
}

export async function GET(request: NextRequest) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return fail("Omni AI server setup is incomplete. Add SUPABASE_SERVICE_ROLE_KEY in Vercel.", 503);
  const context = await getContext(request);
  if (!context) return fail("Please sign in again to manage your API keys.", 401);
  if (!process.env.OMNI_ENCRYPTION_KEY) return fail("Omni AI's server encryption key is not configured yet.", 503);

  const { data, error } = await context.admin
    .from("provider_credentials")
    .select("provider,base_url,model_override")
    .eq("user_id", context.user.id);

  if (error) return fail("Could not load your API key settings. The provider_credentials table may be missing.", 503);

  const saved = new Map((data || []).map((row: any) => [row.provider, row]));
  const providers = (Object.keys(PROVIDER_NAMES) as ProviderId[]).map((id) => {
    const row = saved.get(id);
    return {
      id,
      name: PROVIDER_NAMES[id],
      configured: Boolean(row),
      models: MODELS.filter((model) => model.provider === id).map(({ id: modelId, name }) => ({ id: modelId, name })),
      ...(row?.base_url ? { baseUrl: row.base_url } : {}),
      ...(row?.model_override ? { modelOverride: row.model_override } : {})
    };
  });
  return NextResponse.json({ providers });
}

export async function POST(request: NextRequest) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return fail("Omni AI server setup is incomplete. Add SUPABASE_SERVICE_ROLE_KEY in Vercel.", 503);
  const context = await getContext(request);
  if (!context) return fail("Please sign in again to save your API key.", 401);
  if (!process.env.OMNI_ENCRYPTION_KEY) return fail("Omni AI's server encryption key is not configured yet.", 503);

  const body = await request.json().catch(() => null);
  const provider = body?.provider as ProviderId;
  if (!allowedProviders.has(provider)) return fail("Choose a supported AI provider.");

  const apiKey = typeof body?.apiKey === "string" ? body.apiKey.trim() : "";
  const baseUrl = typeof body?.baseUrl === "string" ? body.baseUrl.trim().replace(/\/+$/, "") : "";
  const modelOverride = typeof body?.modelOverride === "string" ? body.modelOverride.trim() : "";

  if (provider === "christy") {
    if (!baseUrl || !isSafeHttpsUrl(baseUrl)) {
      return fail("Christy AI needs a public HTTPS base URL. Do not include /chat/completions at the end.");
    }
  } else if (baseUrl) {
    return fail("A custom endpoint is only supported for Christy AI.");
  }
  if (apiKey.length > 4096) return fail("That API key is too long.");
  if (modelOverride.length > 160) return fail("The model ID is too long.");

  const { data: existing, error: existingError } = await context.admin
    .from("provider_credentials")
    .select("encrypted_api_key")
    .eq("user_id", context.user.id)
    .eq("provider", provider)
    .maybeSingle();

  if (existingError) return fail("Could not read the existing API key record.", 503);
  if (!apiKey && !existing?.encrypted_api_key) return fail("Paste your own API key before saving.");

  let encryptedApiKey = existing?.encrypted_api_key as string | undefined;
  if (apiKey) {
    try {
      encryptedApiKey = encryptProviderKey(apiKey);
    } catch {
      return fail("The server could not encrypt this key. Check OMNI_ENCRYPTION_KEY.", 503);
    }
  }
  if (!encryptedApiKey) return fail("Could not store the API key.");

  const { error } = await context.admin.from("provider_credentials").upsert({
    user_id: context.user.id,
    provider,
    encrypted_api_key: encryptedApiKey,
    base_url: provider === "christy" ? baseUrl : null,
    model_override: modelOverride || null,
    updated_at: new Date().toISOString()
  }, { onConflict: "user_id,provider" });

  if (error) return fail("Could not save this API key to the database.", 503);
  return NextResponse.json({ saved: true, provider });
}

export async function DELETE(request: NextRequest) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return fail("Omni AI server setup is incomplete. Add SUPABASE_SERVICE_ROLE_KEY in Vercel.", 503);
  const context = await getContext(request);
  if (!context) return fail("Please sign in again to remove your API key.", 401);
  const body = await request.json().catch(() => null);
  const provider = body?.provider as ProviderId;
  if (!allowedProviders.has(provider)) return fail("Choose a supported AI provider.");

  const { error } = await context.admin.from("provider_credentials")
    .delete()
    .eq("user_id", context.user.id)
    .eq("provider", provider);
  if (error) return fail("Could not remove this API key.", 503);
  return NextResponse.json({ removed: true, provider });
}
