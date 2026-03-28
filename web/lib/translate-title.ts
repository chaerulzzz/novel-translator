// Lightweight title translation for Korean chapter titles.
// Normalizes "167화" → "Chapter 167" and "167화 어둠의 끝" → "Chapter 167 - End of Darkness"

import { prisma } from "@/lib/db";
import Anthropic from "@anthropic-ai/sdk";

const KOREAN_EPISODE_RE = /^(\d+)\s*[화회]$/;
const KOREAN_EPISODE_WITH_NAME_RE = /^(\d+)\s*[화회]\s+(.+)$/;
const HAS_KOREAN_RE = /[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/;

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
 * Normalizes a Korean chapter title to English.
 * - "167화" → "Chapter 167"
 * - "167화 어둠의 끝" → "Chapter 167 - End of Darkness"
 * - "어둠의 끝" (pure Korean, no number) → "Chapter 257 - End of Darkness" (uses chapterNumber)
 * - Non-Korean or already English titles are returned as-is.
 *
 * Falls back to keeping Korean text if AI translation fails.
 */
export async function normalizeKoreanTitle(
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

    const translatedName = await translateShortText(koreanName);
    if (translatedName) {
      return `Chapter ${chapterNum} - ${translatedName}`;
    }
    return `Chapter ${chapterNum} - ${koreanName}`;
  }

  // Pure Korean text (no number prefix) — translate the whole title
  if (HAS_KOREAN_RE.test(trimmed)) {
    const translated = await translateShortText(trimmed);
    return translated ?? trimmed;
  }

  // Non-Korean — return as-is
  return trimmed;
}

/**
 * Translates a short Korean string to English using the configured AI provider.
 * Returns null if translation fails (no API key, error, etc.)
 */
async function translateShortText(text: string): Promise<string | null> {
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

    const prompt = `Translate this Korean text to English. Reply with ONLY the translated text, nothing else:\n${text}`;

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
      model,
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
