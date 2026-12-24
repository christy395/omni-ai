import { isIP } from "node:net";
import { ObjectId } from "mongodb";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { encryptProviderKey } from "@/lib/crypto";
import { getMongoDb } from "@/lib/mongodb";
import { MODELS, PROVIDER_NAMES, type ProviderId } from "@/lib/models";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const allowedProviders = new Set(Object.keys(PROVIDER_NAMES));

function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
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
  try {
    const user = await getCurrentUser(request);
    if (!user) return fail("Please sign in again to manage your API keys.", 401);
    if (!process.env.OMNI_ENCRYPTION_KEY) return fail("Omni AI's server encryption key is not configured yet.", 503);
    const db = await getMongoDb();
    const data = await db.collection("provider_credentials")
      .find({ userId: new ObjectId(user.id) })
      .project({ provider: 1, base_url: 1, model_override: 1, _id: 0 })
      .toArray();
    const saved = new Map<string, any>(data.map((row: any) => [String(row.provider), row] as [string, any]));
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
  } catch (error) {
    console.error("Omni AI credential status error:", error);
    return fail("Could not load your API key settings. Check the MongoDB connection.", 503);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return fail("Please sign in again to save your API key.", 401);
    if (!process.env.OMNI_ENCRYPTION_KEY) return fail("Omni AI's server encryption key is not configured yet.", 503);

    const body = await request.json().catch(() => null);
    const provider = body?.provider as ProviderId;
    if (!allowedProviders.has(provider)) return fail("Choose a supported AI provider.");

    const apiKey = typeof body?.apiKey === "string" ? body.apiKey.trim() : "";
    const baseUrl = typeof body?.baseUrl === "string" ? body.baseUrl.trim().replace(/\/+$/, "") : "";
    const modelOverride = typeof body?.modelOverride === "string" ? body.modelOverride.trim() : "";

    if (provider === "christy") {
      if (!baseUrl || !isSafeHttpsUrl(baseUrl)) return fail("Christy AI needs a public HTTPS base URL. Do not include /chat/completions at the end.");
    } else if (baseUrl) return fail("A custom endpoint is only supported for Christy AI.");
    if (apiKey.length > 4096) return fail("That API key is too long.");
    if (modelOverride.length > 160) return fail("The model ID is too long.");

    const db = await getMongoDb();
    const userId = new ObjectId(user.id);
    const existing = await db.collection("provider_credentials").findOne(
      { userId, provider },
      { projection: { encrypted_api_key: 1 } }
    );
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

    await db.collection("provider_credentials").updateOne(
      { userId, provider },
      {
        $set: {
          encrypted_api_key: encryptedApiKey,
          base_url: provider === "christy" ? baseUrl : null,
          model_override: modelOverride || null,
          updatedAt: new Date()
        },
        $setOnInsert: { createdAt: new Date() }
      },
      { upsert: true }
    );
    return NextResponse.json({ saved: true, provider });
  } catch (error) {
    console.error("Omni AI credential save error:", error);
    return fail("Could not save this API key to MongoDB.", 503);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await getCurrentUser(request);
    if (!user) return fail("Please sign in again to remove your API key.", 401);
    const body = await request.json().catch(() => null);
    const provider = body?.provider as ProviderId;
    if (!allowedProviders.has(provider)) return fail("Choose a supported AI provider.");
    const db = await getMongoDb();
    await db.collection("provider_credentials").deleteOne({
      userId: new ObjectId(user.id),
      provider
    });
    return NextResponse.json({ removed: true, provider });
  } catch (error) {
    console.error("Omni AI credential delete error:", error);
    return fail("Could not remove this API key from MongoDB.", 503);
  }
}
