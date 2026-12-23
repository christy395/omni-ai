export type ProviderId = "openai" | "xai" | "gemini" | "glm" | "christy" | "anthropic";

export type ModelOption = {
  id: string;
  provider: ProviderId;
  name: string;
  description: string;
  tag?: string;
};

// These are editable provider API model IDs, not guaranteed entitlements.
// If a provider changes its catalogue, update the IDs to ones enabled for your key.
export const MODELS: ModelOption[] = [
  { id: "gpt-4.1", provider: "openai", name: "GPT-4.1", description: "Advanced reasoning and coding", tag: "OpenAI" },
  { id: "gpt-4.1-mini", provider: "openai", name: "GPT-4.1 mini", description: "Fast everyday assistant", tag: "OpenAI" },
  { id: "o3-mini", provider: "openai", name: "o3-mini", description: "Reasoning-focused model", tag: "OpenAI" },
  { id: "grok-3", provider: "xai", name: "Grok 3", description: "xAI general-purpose model", tag: "xAI" },
  { id: "grok-3-mini", provider: "xai", name: "Grok 3 mini", description: "Fast reasoning model", tag: "xAI" },
  { id: "gemini-2.5-pro", provider: "gemini", name: "Gemini 2.5 Pro", description: "Advanced multimodal reasoning", tag: "Google" },
  { id: "gemini-2.5-flash", provider: "gemini", name: "Gemini 2.5 Flash", description: "Fast multimodal responses", tag: "Google" },
  { id: "glm-4.5", provider: "glm", name: "GLM-4.5", description: "Z.ai coding and reasoning", tag: "Z.ai" },
  { id: "glm-4.5-air", provider: "glm", name: "GLM-4.5 Air", description: "Lighter GLM model", tag: "Z.ai" },
  { id: "christy-ai-1-nano", provider: "christy", name: "Christy AI 1 Nano", description: "Your own AI model endpoint", tag: "Your model" },
  { id: "claude-sonnet-4-20250514", provider: "anthropic", name: "Claude Sonnet 4", description: "Balanced intelligence and speed", tag: "Anthropic" },
  { id: "claude-opus-4-1-20250805", provider: "anthropic", name: "Claude Opus 4.1", description: "Advanced reasoning and long tasks", tag: "Anthropic" },
  { id: "claude-3-5-haiku-latest", provider: "anthropic", name: "Claude Haiku", description: "Fast, efficient responses", tag: "Anthropic" }
];

export const PROVIDER_NAMES: Record<ProviderId, string> = {
  openai: "OpenAI",
  xai: "xAI · Grok",
  gemini: "Google Gemini",
  glm: "GLM · Z.ai",
  christy: "Christy AI",
  anthropic: "Anthropic"
};
