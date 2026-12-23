export type ProviderId = "openai" | "xai" | "gemini" | "glm" | "christy" | "anthropic";

export type ModelOption = {
  id: string;
  provider: ProviderId;
  name: string;
  description: string;
  tag?: string;
};

// Keep these identifiers aligned with the provider APIs. Provider access and
// model availability can vary by account, region, and billing configuration.
export const MODELS: ModelOption[] = [
  { id: "gpt-6.3-astra", provider: "openai", name: "GPT-6.3 Astra", description: "Flagship reasoning and coding", tag: "OpenAI" },
  { id: "gpt-6.2-sol", provider: "openai", name: "GPT-6.2 Sol", description: "Balanced everyday intelligence", tag: "OpenAI" },
  { id: "gpt-6.1-terra", provider: "openai", name: "GPT-6.1 Terra", description: "Fast visual reasoning and writing", tag: "OpenAI" },
  { id: "gpt-6-luna", provider: "openai", name: "GPT-6 Luna", description: "Efficient, cost-sensitive model", tag: "OpenAI" },
  { id: "grok-4.7", provider: "xai", name: "Grok 4.7", description: "xAI reasoning and text generation", tag: "xAI" },
  { id: "grok-4.6", provider: "xai", name: "Grok 4.6", description: "Previous Grok generation", tag: "xAI" },
  { id: "gemini-4-argon", provider: "gemini", name: "Gemini 4 Argon", description: "Advanced Gemini model", tag: "Google" },
  { id: "gemini-3.8-flash", provider: "gemini", name: "Gemini 3.8 Flash", description: "Fast multimodal responses", tag: "Google" },
  { id: "gemini-3.5-flash", provider: "gemini", name: "Gemini 3.5 Flash", description: "Fast general-purpose model", tag: "Google" },
  { id: "glm-5.4", provider: "glm", name: "GLM-5.4", description: "Z.ai flagship model", tag: "Z.ai" },
  { id: "glm-5.3-flash", provider: "glm", name: "GLM-5.3 Flash", description: "Fast multimodal model", tag: "Z.ai" },
  { id: "glm-5.3", provider: "glm", name: "GLM-5.3", description: "Long-horizon coding and reasoning", tag: "Z.ai" },
  { id: "christy-ai-1-nano", provider: "christy", name: "Christy AI 1 Nano", description: "Your own AI model endpoint", tag: "Your model" },
  { id: "claude-opus-5-6", provider: "anthropic", name: "Claude Opus 5.6", description: "Advanced reasoning and long tasks", tag: "Anthropic" },
  { id: "claude-sonnet-5-6", provider: "anthropic", name: "Claude Sonnet 5.6", description: "Balanced speed and intelligence", tag: "Anthropic" },
  { id: "claude-haiku-5-5", provider: "anthropic", name: "Claude Haiku 5.5", description: "Fast, efficient responses", tag: "Anthropic" }
];

export const PROVIDER_NAMES: Record<ProviderId, string> = {
  openai: "OpenAI",
  xai: "xAI · Grok",\n  gemini: "Google Gemini",
  glm: "GLM · Z.ai",
  christy: "Christy AI",
  anthropic: "Anthropic"
};
