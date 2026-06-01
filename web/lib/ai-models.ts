export const DEFAULT_DEEPSEEK_MODEL = "deepseek-v4-flash";

const LEGACY_DEEPSEEK_MODEL_MAP: Record<string, string> = {
  "deepseek-chat": DEFAULT_DEEPSEEK_MODEL,
  "deepseek-reasoner": DEFAULT_DEEPSEEK_MODEL,
};

export function normalizeProviderModel(provider: string, model: string): string {
  if (provider !== "deepseek") return model;
  return LEGACY_DEEPSEEK_MODEL_MAP[model] ?? model;
}
