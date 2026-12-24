import { NextResponse } from "next/server";
import { MODELS, PROVIDER_NAMES, type ProviderId } from "@/lib/models";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public model catalogue only. Per-user key status is private to /api/credentials. */
export async function GET() {
  const providers = (Object.keys(PROVIDER_NAMES) as ProviderId[]).map((id) => ({
    id,
    name: PROVIDER_NAMES[id],
    models: MODELS.filter((model) => model.provider === id).map(({ id: modelId, name }) => ({ id: modelId, name }))
  }));
  return NextResponse.json({ providers });
}
