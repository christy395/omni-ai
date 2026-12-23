import { NextResponse } from "next/server";
import { MODELS, PROVIDER_NAMES, type ProviderId } from "@/lib/models";

export const dynamic = "force-dynamic";

const configured: Record<ProviderId, boolean> = {
  openai: Boolean(process.env.OPENAI_API_KEY),\n  xai: Boolean(process.env.XAI_API_KEY),
  gemini: Boolean(process.env.GEMINI_API_KEY),
  glm: Boolean(process.env.GLM_API_KEY),
  christy: Boolean(process.env.CHRISTY_AI_API_KEY && process.env.CHRISTY_AI_BASE_URL),
  anthropic: Boolean(process.env.ANTHROPIC_API_KEY)
};

export async function GET() {
  const providers = Object.entries(PROVIDER_NAMES).map(([id, name]) => ({
    id,
    name,
    configured: configured[id as ProviderId],
    models: MODELS.filter((model) => model.provider === id).map(({ id, name, description }) => ({
      id, name, description
    }))
  }));

  return NextResponse.json({ providers });
}
