// Lightweight title translation for non-English chapter titles.
// Normalizes "167화" → "Chapter 167", "167화 어둠의 끝" → "Chapter 167 - End of Darkness",
// and translates Chinese/Japanese titles via AI.

import { prisma } from "@/lib/db";
import { normalizeProviderModel } from "@/lib/ai-models";
import Anthropic from "@anthropic-ai/sdk";

const KOREAN_EPISODE_RE = /^(\d+)\s*[화회]$/;
const KOREAN_EPISODE_WITH_NAME_RE = /^(\d+)\s*[화회]\s+(.+)$/;
const HAS_KOREAN_RE = /[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/;
const HAS_CJK_RE = /[\u4E00-\u9FFF\u3400-\u4DBF]/; // Chinese characters (CJK Unified Ideographs)
const HAS_JAPANESE_RE = /[\u3040-\u309F\u30A0-\u30FF]/; // Hiragana + Katakana

const ENV_KEYS: Record<string, string | undefined> = {
  deepseek: process.env.DEEPSEEK_API_KEY,
  anthropic: process.env.ANTHROPIC_API_KEY,
  openai: process.env.OPENAI_API_KEY,
};

const PROVIDER_ENDPOINTS: Record<string, string> = {
  deepseek: "https://api.deepseek.com/v1/chat/completions",
  openai: "https://api.openai.com/v1/chat/completions",
};

/**
 * Normalizes a non-English chapter title to English.
 * - "167화" → "Chapter 167"
 * - "167화 어둠의 끝" → "Chapter 167 - End of Darkness"
 * - "어둠의 끝" (pure Korean) → translated via AI
 * - "第1章 绯红" (Chinese) → translated via AI
 * - "第三話 暗闇" (Japanese) → translated via AI
 * - Non-CJK or already English titles are returned as-is.
 *
 * Falls back to keeping the original text if AI translation fails.
 */
export async function normalizeTitle(
  title: string | null,
): Promise<string | null> {
  if (!title) return null;

  const trimmed = title.trim();

  // Simple case: just number + 화/회
  const simpleMatch = trimmed.match(KOREAN_EPISODE_RE);
  if (simpleMatch) {
    return `Chapter ${simpleMatch[1]}`;
  }

  // Number + 화/회 + Korean chapter name
  const namedMatch = trimmed.match(KOREAN_EPISODE_WITH_NAME_RE);
  if (namedMatch) {
    const chapterNum = namedMatch[1];
    const koreanName = namedMatch[2].trim();

    const translatedName = await translateShortText(koreanName, "Korean");
    if (translatedName) {
      return `Chapter ${chapterNum} - ${translatedName}`;
    }
    return `Chapter ${chapterNum} - ${koreanName}`;
  }

  // Pure Korean text (no number prefix)
  if (HAS_KOREAN_RE.test(trimmed)) {
    const translated = await translateShortText(trimmed, "Korean");
    return translated ?? trimmed;
  }

  // Chinese characters (includes Chinese novel titles like "第1章 绯红")
  if (HAS_CJK_RE.test(trimmed)) {
    const translated = await translateShortText(trimmed, "Chinese");
    return translated ?? trimmed;
  }

  // Japanese (Hiragana/Katakana present)
  if (HAS_JAPANESE_RE.test(trimmed)) {
    const translated = await translateShortText(trimmed, "Japanese");
    return translated ?? trimmed;
  }

  // Already English or other — return as-is
  return trimmed;
}

/** @deprecated Use normalizeTitle instead */
export const normalizeKoreanTitle = normalizeTitle;

/**
 * Translates a short Korean string to English using the configured AI provider.
 * Returns null if translation fails (no API key, error, etc.)
 */
async function translateShortText(text: string, language: string = "Korean"): Promise<string | null> {
  try {
    const settings = await prisma.settings.findUnique({ where: { id: "default" } });
    if (!settings) return null;

    const dbKey =
      settings.aiProvider === "deepseek"
        ? settings.deepseekKey
        : settings.aiProvider === "anthropic"
          ? settings.anthropicKey
          : settings.openaiKey;

    const apiKey = dbKey || ENV_KEYS[settings.aiProvider] || null;
    if (!apiKey) return null;

    const prompt = `Translate this ${language} text to English. Reply with ONLY the translated text, nothing else:\n${text}`;

    if (settings.aiProvider === "anthropic") {
      return await callAnthropic(prompt, apiKey, settings.aiModel);
    }
    return await callOpenAI(prompt, apiKey, settings.aiProvider, settings.aiModel);
  } catch {
    return null;
  }
}

async function callAnthropic(prompt: string, apiKey: string, model: string): Promise<string> {
  const client = new Anthropic({ apiKey });
  const response = await client.messages.create({
    model,
    max_tokens: 100,
    temperature: 0.3,
    messages: [{ role: "user", content: prompt }],
  });
  const block = response.content[0];
  if (block.type !== "text") return prompt;
  return block.text.trim();
}

async function callOpenAI(
  prompt: string,
  apiKey: string,
  provider: string,
  model: string
): Promise<string> {
  const endpoint = PROVIDER_ENDPOINTS[provider];
  if (!endpoint) return prompt;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: normalizeProviderModel(provider, model),
      temperature: 0.3,
      max_tokens: 100,
      messages: [{ role: "user", content: prompt }],
    }),
  });

  if (!response.ok) return prompt;

  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content;
  return typeof content === "string" ? content.trim() : prompt;
}
