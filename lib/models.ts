export type ProviderId = "openai" | "gemini" | "glm" | "christy" | "anthropic";

export type ModelOption = {
  id: string;
  provider: ProviderId;
  name: string;
  description: string;
  tag?: string;
};

export const MODELS: ModelOption[] = [
  { id: "gpt-4.1", provider: "openai", name: "GPT-4.1", description: "Advanced general-purpose model", tag: "OpenAI" },
  { id: "gpt-4.1-mini", provider: "openai", name: "GPT-4.1 Mini", description: "Fast, efficient responses", tag: "OpenAI" },
  { id: "gemini-2.5-flash", provider: "gemini", name: "Gemini 2.5 Flash", description: "Fast multimodal model", tag: "Google" },
  { id: "gemini-2.5-pro", provider: "gemini", name: "Gemini 2.5 Pro", description: "Advanced reasoning and analysis", tag: "Google" },
  { id: "glm-4.5", provider: "glm", name: "GLM-4.5", description: "Z.ai GLM model family", tag: "Z.ai" },
  { id: "glm-4.5-air", provider: "glm", name: "GLM-4.5 Air", description: "Lighter GLM model option", tag: "Z.ai" },
  { id: "christy-ai-1-nano", provider: "christy", name: "Christy AI 1 Nano", description: "Your own AI model endpoint", tag: "Your model" },
  { id: "claude-3-7-sonnet-latest", provider: "anthropic", name: "Claude Sonnet", description: "Anthropic model family", tag: "Anthropic" }
];

export const PROVIDER_NAMES: Record<ProviderId, string> = {
  openai: "OpenAI",
  gemini: "Google Gemini",
  glm: "GLM · Z.ai",
  christy: "Christy AI",
  anthropic: "Anthropic"
};
