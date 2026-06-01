// Multi-model translation abstraction.
// Supports DeepSeek and OpenAI (same API format) and Anthropic (native SDK).

import Anthropic from "@anthropic-ai/sdk";
import { normalizeProviderModel } from "@/lib/ai-models";

export interface TranslationConfig {
  provider: "deepseek" | "anthropic" | "openai";
  model: string;
  apiKey: string;
  temperature: number;
  systemPrompt: string;
}

export interface GlossaryEntry {
  original: string;
  translated: string;
  type: string;
  description?: string | null;
}

export interface TranslationResult {
  translatedText: string;
  glossarySuggestions: GlossaryEntry[];
}

type ChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: unknown;
    };
  }>;
};

const PROVIDER_ENDPOINTS: Record<string, string> = {
  deepseek: "https://api.deepseek.com/v1/chat/completions",
  openai: "https://api.openai.com/v1/chat/completions",
};

const LANGUAGE_NAMES: Record<string, string> = {
  ja: "Japanese",
  ko: "Korean",
  zh: "Chinese",
  en: "English",
};

// Build the user message that includes the glossary and the text to translate.
function buildUserMessage(
  text: string,
  sourceLanguage: string,
  glossary: GlossaryEntry[]
): string {
  const langName = LANGUAGE_NAMES[sourceLanguage] ?? sourceLanguage;
  const parts: string[] = [];

  if (glossary.length > 0) {
    const glossaryLines = glossary
      .map((g) =>
        g.description?.trim()
          ? `- ${g.original} → ${g.translated} (${g.type}) — ${g.description.trim()}`
          : `- ${g.original} → ${g.translated} (${g.type})`
      )
      .join("\n");
    parts.push(`Use these translations consistently:\n${glossaryLines}`);
  }

  parts.push(
    `Translate the following ${langName} text to English. Your response must start with the translated chapter text. Do not put glossary JSON before the translation:\n\n${text}`
  );

  parts.push(
    `At the very end, after the full translation, return any NEW character names, place names, titles, organizations, or important terms you found that are NOT already in the glossary above.\nReturn the glossary suggestions as JSON using EXACTLY this marker format:\n###GLOSSARY_SUGGESTIONS###\n[{"original": "...", "translated": "...", "type": "character", "description": "..."}]\n###END_GLOSSARY_SUGGESTIONS###\nIf there are no new terms, still include the markers and return an empty JSON array: [].`
  );

  return parts.join("\n\n");
}

// Call Anthropic API using the official SDK (different format from OpenAI).
async function callAnthropic(
  userMessage: string,
  config: TranslationConfig
): Promise<string> {
  const client = new Anthropic({ apiKey: config.apiKey });
  const response = await client.messages.create({
    model: config.model,
    max_tokens: 8192,
    temperature: config.temperature,
    system: config.systemPrompt,
    messages: [{ role: "user", content: userMessage }],
  });
  const block = response.content[0];
  if (block.type !== "text") {
    throw new Error(`Unexpected Anthropic response content type: ${block.type}`);
  }
  return block.text;
}

// Call OpenAI-compatible chat completions API (DeepSeek and OpenAI both use this format).
async function callOpenAICompatible(
  userMessage: string,
  config: TranslationConfig
): Promise<string> {
  const endpoint = PROVIDER_ENDPOINTS[config.provider];
  if (!endpoint) {
    throw new Error(`No endpoint configured for provider: ${config.provider}`);
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: normalizeProviderModel(config.provider, config.model),
      temperature: config.temperature,
      messages: [
        { role: "system", content: config.systemPrompt },
        { role: "user", content: userMessage },
      ],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    const details =
      errorText.trim() || "Provider returned an empty error response.";
    throw new Error(
      `${config.provider} API error ${response.status}: ${details}`
    );
  }

  const responseText = await response.text();
  if (!responseText.trim()) {
    throw new Error(`${config.provider} API returned an empty response body.`);
  }

  let data: ChatCompletionResponse;
  try {
    data = JSON.parse(responseText) as ChatCompletionResponse;
  } catch {
    throw new Error(
      `${config.provider} API returned a non-JSON response: ${responseText.slice(0, 500)}`
    );
  }

  const content = data.choices?.[0]?.message?.content;
  if (typeof content !== "string") {
    throw new Error(
      `Unexpected response format from ${config.provider}: ${JSON.stringify(data)}`
    );
  }
  return content;
}

// Parse glossary suggestions from the AI response.
// Returns the cleaned translation text (without the glossary block) and the suggestions.
function parseResponse(rawResponse: string): TranslationResult {
  const startMarker = "###GLOSSARY_SUGGESTIONS###";
  const endMarker = "###END_GLOSSARY_SUGGESTIONS###";

  const startIndex = rawResponse.indexOf(startMarker);
  if (startIndex === -1) {
    return { translatedText: rawResponse.trim(), glossarySuggestions: [] };
  }

  const translatedText = rawResponse.slice(0, startIndex).trim();
  if (!translatedText) {
    throw new Error("AI response did not include translated chapter text. Please retry.");
  }
  const afterStart = rawResponse.slice(startIndex + startMarker.length);
  const endIndex = afterStart.indexOf(endMarker);
  const jsonBlock =
    endIndex === -1
      ? afterStart.trim()
      : afterStart.slice(0, endIndex).trim();

  let glossarySuggestions: GlossaryEntry[] = [];
  try {
    const parsed = JSON.parse(cleanGlossaryJsonBlock(jsonBlock));
    if (Array.isArray(parsed)) {
      glossarySuggestions = parsed.filter(
        (item) =>
          typeof item.original === "string" &&
          typeof item.translated === "string" &&
          (item.description === undefined ||
            item.description === null ||
            typeof item.description === "string")
      );
    }
  } catch {
    // If JSON parsing fails, ignore glossary suggestions — translation is still usable.
    console.warn("Failed to parse glossary suggestions JSON:", jsonBlock);
  }

  return { translatedText, glossarySuggestions };
}

function cleanGlossaryJsonBlock(jsonBlock: string): string {
  let cleaned = jsonBlock.trim();

  if (cleaned.startsWith("```")) {
    cleaned = cleaned
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }

  const firstArray = cleaned.indexOf("[");
  const lastArray = cleaned.lastIndexOf("]");
  if (firstArray !== -1 && lastArray !== -1 && lastArray > firstArray) {
    return cleaned.slice(firstArray, lastArray + 1);
  }

  return cleaned;
}

function parseGlossaryArray(rawResponse: string): GlossaryEntry[] {
  try {
    const parsed = JSON.parse(cleanGlossaryJsonBlock(rawResponse));
    if (!Array.isArray(parsed)) return [];

    return parsed.filter(
      (item) =>
        typeof item.original === "string" &&
        typeof item.translated === "string" &&
        item.original.trim().length > 0 &&
        item.translated.trim().length > 0 &&
        (item.description === undefined ||
          item.description === null ||
          typeof item.description === "string")
    );
  } catch {
    console.warn("Failed to parse extracted glossary JSON:", rawResponse);
    return [];
  }
}

export async function extractGlossarySuggestions(
  originalText: string,
  translatedText: string,
  sourceLanguage: string,
  existingGlossary: GlossaryEntry[],
  config: TranslationConfig
): Promise<GlossaryEntry[]> {
  const langName = LANGUAGE_NAMES[sourceLanguage] ?? sourceLanguage;
  const existing =
    existingGlossary.length > 0
      ? existingGlossary
          .map((g) => `- ${g.original} → ${g.translated} (${g.type})`)
          .join("\n")
      : "None";

  const userMessage = [
    `Extract glossary entries from this saved ${langName} novel chapter and its English translation.`,
    "Return important recurring character names, place names, titles, organizations, and special terms.",
    "Do not include common nouns, generic phrases, chapter genre labels, or ordinary dialogue phrases.",
    "Use the source text for `original` and the English translation for `translated`.",
    `Existing glossary entries to skip:\n${existing}`,
    'Return ONLY a valid JSON array like: [{"original":"...","translated":"...","type":"character","description":"..."}]',
    "If there are no useful terms, return [].",
    `SOURCE TEXT:\n${originalText}`,
    `ENGLISH TRANSLATION:\n${translatedText}`,
  ].join("\n\n");

  let rawResponse: string;

  if (config.provider === "deepseek" || config.provider === "openai") {
    rawResponse = await callOpenAICompatible(userMessage, config);
  } else if (config.provider === "anthropic") {
    rawResponse = await callAnthropic(userMessage, config);
  } else {
    throw new Error(`Unknown provider: "${config.provider}". Use "deepseek", "openai", or "anthropic".`);
  }

  return parseGlossaryArray(rawResponse);
}

// Main translation function. Call this from the API route.
export async function translate(
  text: string,
  sourceLanguage: string,
  glossary: GlossaryEntry[],
  config: TranslationConfig
): Promise<TranslationResult> {
  const userMessage = buildUserMessage(text, sourceLanguage, glossary);

  let rawResponse: string;

  if (config.provider === "deepseek" || config.provider === "openai") {
    rawResponse = await callOpenAICompatible(userMessage, config);
  } else if (config.provider === "anthropic") {
    rawResponse = await callAnthropic(userMessage, config);
  } else {
    throw new Error(`Unknown provider: "${config.provider}". Use "deepseek", "openai", or "anthropic".`);
  }

  return parseResponse(rawResponse);
}
